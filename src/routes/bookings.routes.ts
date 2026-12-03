import { Router, Response } from 'express';
import { ObjectId } from 'mongodb';
import Stripe from 'stripe';
import { collections } from '../config/db.js';
import {
  verifyToken,
  verifyRenter,
  verifyOwner,
  verifyOwnerOrAdmin,
  AuthRequest,
} from '../middlewares/auth.js';
import { sendBookingConfirmationEmails } from '../utils/mailer.js';

const router = Router();

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key === 'sk_test_placeholder') {
    throw new Error('Stripe secret key is not configured on the server');
  }
  return new Stripe(key);
}

function calculateRentalUnits(startDate: Date, endDate: Date, rentalType: string): number {
  const diffMs = endDate.getTime() - startDate.getTime();
  const days = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  if (rentalType === 'Weekly') return Math.max(1, Math.ceil(days / 7));
  if (rentalType === 'Monthly') return Math.max(1, Math.ceil(days / 30));
  return days;
}

// Customer: Create booking & Stripe Checkout Session
router.post('/checkout', verifyToken, verifyRenter, async (req: AuthRequest, res: Response) => {
  try {
    const { equipmentId, startDate, endDate, quantity, contactNumber, deliveryAddress, additionalNotes } = req.body;

    if (!equipmentId || !ObjectId.isValid(equipmentId) || !startDate || !endDate || !contactNumber || !deliveryAddress) {
      res.status(400).json({ success: false, message: 'All required booking fields must be provided' });
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      res.status(400).json({ success: false, message: 'End date must be after start date' });
      return;
    }

    const reqQty = Math.max(1, Number(quantity) || 1);
    const equipment = await collections.equipment().findOne({ _id: new ObjectId(equipmentId) });
    if (!equipment || equipment.status !== 'Approved') {
      res.status(404).json({ success: false, message: 'Equipment not found or not approved' });
      return;
    }

    if (equipment.availableQuantity < reqQty) {
      res.status(400).json({
        success: false,
        message: `Only ${equipment.availableQuantity} unit(s) available for rent`,
      });
      return;
    }

    const units = calculateRentalUnits(start, end, equipment.rentalType);
    const totalAmount = Number((units * equipment.rentalPrice * reqQty).toFixed(2));

    const now = new Date();
    const bookingDoc = {
      equipmentId: equipment._id!,
      equipmentName: equipment.name,
      equipmentImage: equipment.image,
      rentalType: equipment.rentalType,
      unitPrice: equipment.rentalPrice,
      customerId: new ObjectId(req.user!.userId),
      customerName: req.user!.name,
      customerEmail: req.user!.email,
      ownerId: equipment.ownerId,
      ownerName: equipment.ownerName,
      ownerEmail: equipment.ownerEmail,
      startDate: start,
      endDate: end,
      quantity: reqQty,
      contactNumber: String(contactNumber).trim(),
      deliveryAddress: String(deliveryAddress).trim(),
      additionalNotes: String(additionalNotes || '').trim(),
      totalAmount,
      paymentStatus: 'pending' as const,
      bookingStatus: 'Pending' as const,
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await collections.bookings().insertOne(bookingDoc);
    const bookingId = insertResult.insertedId.toString();

    const stripe = getStripe();
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: req.user!.email,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${equipment.name} (${units} ${equipment.rentalType} x ${reqQty})`,
              description: `Rental from ${start.toISOString().split('T')[0]} to ${end.toISOString().split('T')[0]}`,
              images: equipment.image.startsWith('http') ? [equipment.image] : undefined,
            },
            unit_amount: Math.round(totalAmount * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        bookingId,
        equipmentId: equipment._id!.toString(),
        customerId: req.user!.userId,
      },
      success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/payment/cancel?booking_id=${bookingId}`,
    });

    await collections.bookings().updateOne(
      { _id: insertResult.insertedId },
      { $set: { stripeSessionId: session.id } }
    );

    res.json({
      success: true,
      checkoutUrl: session.url,
      sessionId: session.id,
      bookingId,
      totalAmount,
    });
  } catch (error: any) {
    console.error('Checkout error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to initiate payment checkout',
    });
  }
});

// Verify Stripe payment & record transaction in payments collection
router.post('/verify-payment', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) {
      res.status(400).json({ success: false, message: 'Stripe session ID is required' });
      return;
    }

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(String(sessionId));

    if (session.payment_status !== 'paid') {
      res.status(400).json({ success: false, message: 'Payment has not been completed' });
      return;
    }

    const bookingId = session.metadata?.bookingId;
    if (!bookingId || !ObjectId.isValid(bookingId)) {
      res.status(400).json({ success: false, message: 'Invalid booking reference in payment session' });
      return;
    }

    const booking = await collections.bookings().findOne({ _id: new ObjectId(bookingId) });
    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking record not found' });
      return;
    }

    if (booking.customerId.toString() !== req.user!.userId && req.user!.role !== 'Admin') {
      res.status(403).json({ success: false, message: 'Forbidden: You cannot verify another user booking' });
      return;
    }

    // Idempotency check
    const existingPayment = await collections.payments().findOne({ stripeSessionId: session.id });
    if (existingPayment) {
      res.json({ success: true, message: 'Payment already verified', booking, payment: existingPayment });
      return;
    }

    const now = new Date();
    const updatedBooking = await collections.bookings().findOneAndUpdate(
      { _id: booking._id },
      {
        $set: {
          paymentStatus: 'paid',
          bookingStatus: 'Confirmed',
          updatedAt: now,
        },
      },
      { returnDocument: 'after' }
    );

    const paymentDoc = {
      bookingId: booking._id!,
      customerId: booking.customerId,
      customerEmail: booking.customerEmail,
      ownerId: booking.ownerId,
      equipmentId: booking.equipmentId,
      equipmentName: booking.equipmentName,
      amount: booking.totalAmount,
      currency: session.currency || 'usd',
      stripeSessionId: session.id,
      paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : undefined,
      status: 'succeeded' as const,
      createdAt: now,
    };

    const paymentResult = await collections.payments().insertOne(paymentDoc);

    // Decrement available quantity safely
    await collections.equipment().updateOne(
      { _id: booking.equipmentId, availableQuantity: { $gte: booking.quantity } },
      { $inc: { availableQuantity: -booking.quantity }, $set: { updatedAt: now } }
    );

    // Fire-and-forget email notification
    sendBookingConfirmationEmails({
      customerEmail: booking.customerEmail,
      customerName: booking.customerName,
      ownerEmail: booking.ownerEmail,
      ownerName: booking.ownerName,
      equipmentName: booking.equipmentName,
      startDate: booking.startDate.toISOString().split('T')[0],
      endDate: booking.endDate.toISOString().split('T')[0],
      totalAmount: booking.totalAmount,
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Payment verified and booking confirmed',
      booking: updatedBooking,
      payment: { ...paymentDoc, _id: paymentResult.insertedId },
    });
  } catch (error: any) {
    console.error('Verify payment error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to verify payment' });
  }
});

// Customer: My Rentals (with optional pagination)
router.get('/my-rentals', verifyToken, verifyRenter, async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
    const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit || '10'), 10)));
    const skip = (page - 1) * limit;

    const filter = { customerId: new ObjectId(req.user!.userId) };
    const [bookings, total] = await Promise.all([
      collections.bookings().find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collections.bookings().countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: bookings,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('My rentals error:', error);
    res.status(500).json({ success: false, message: 'Failed to load rentals' });
  }
});

// Owner: My Equipment Rentals
router.get('/owner-rentals', verifyToken, verifyOwner, async (req: AuthRequest, res: Response) => {
  try {
    const bookings = await collections
      .bookings()
      .find({ ownerId: new ObjectId(req.user!.userId) })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ success: true, data: bookings });
  } catch (error) {
    console.error('Owner rentals error:', error);
    res.status(500).json({ success: false, message: 'Failed to load owner rentals' });
  }
});

// Owner or Admin: Update booking status
router.patch('/:id/status', verifyToken, verifyOwnerOrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const { bookingStatus } = req.body;
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid booking ID' });
      return;
    }

    if (!['Pending', 'Confirmed', 'Completed', 'Cancelled'].includes(bookingStatus)) {
      res.status(400).json({ success: false, message: 'Invalid booking status' });
      return;
    }

    const existing = await collections.bookings().findOne({ _id: new ObjectId(id) });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Booking not found' });
      return;
    }

    if (req.user!.role === 'Owner' && existing.ownerId.toString() !== req.user!.userId) {
      res.status(403).json({ success: false, message: 'Forbidden: Not your equipment booking' });
      return;
    }

    const updated = await collections.bookings().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { bookingStatus, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    res.json({ success: true, message: 'Booking status updated', data: updated });
  } catch (error) {
    console.error('Update booking status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update booking status' });
  }
});

export default router;
