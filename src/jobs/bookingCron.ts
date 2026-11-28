import cron from 'node-cron';
import { collections } from '../config/db.js';

/**
 * Runs every hour to automatically transition Confirmed/Active bookings
 * whose rental endDate has passed into 'Completed' status.
 */
export function startBookingStatusCron(): void {
  cron.schedule('0 * * * *', async () => {
    try {
      const now = new Date();
      const expiredBookings = await collections
        .bookings()
        .find({
          endDate: { $lt: now },
          bookingStatus: { $in: ['Confirmed', 'Active'] },
          paymentStatus: 'paid',
        })
        .toArray();

      if (expiredBookings.length === 0) return;

      for (const booking of expiredBookings) {
        await collections.bookings().updateOne(
          { _id: booking._id },
          { $set: { bookingStatus: 'Completed', updatedAt: now } }
        );
        // Restore rented quantity back to equipment availability
        await collections.equipment().updateOne(
          { _id: booking.equipmentId },
          { $inc: { availableQuantity: booking.quantity }, $set: { updatedAt: now } }
        );
      }

      console.log(`[Cron] Marked ${expiredBookings.length} expired booking(s) as Completed.`);
    } catch (error) {
      console.error('[Cron] Booking status update error:', error);
    }
  });

  console.log('[Cron] Automated booking status job scheduled (hourly).');
}
