import { Router, Response } from 'express';
import { ObjectId } from 'mongodb';
import { collections } from '../config/db.js';
import { verifyToken, verifyAdmin, AuthRequest } from '../middlewares/auth.js';

const router = Router();

router.use(verifyToken, verifyAdmin);

// All Users
router.get('/users', async (_req: AuthRequest, res: Response) => {
  try {
    const users = await collections
      .users()
      .find({}, { projection: { password: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ success: true, data: users });
  } catch (error) {
    console.error('Admin get users error:', error);
    res.status(500).json({ success: false, message: 'Failed to load users' });
  }
});

// Change User Role
router.patch('/users/:id/role', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const { role } = req.body;
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid user ID' });
      return;
    }

    if (!['Customer', 'Owner', 'Admin'].includes(role)) {
      res.status(400).json({ success: false, message: 'Invalid role' });
      return;
    }

    const updated = await collections.users().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { role, updatedAt: new Date() } },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    if (!updated) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.json({ success: true, message: `User role updated to ${role}`, data: updated });
  } catch (error) {
    console.error('Admin change role error:', error);
    res.status(500).json({ success: false, message: 'Failed to update user role' });
  }
});

// Delete User
router.delete('/users/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid user ID' });
      return;
    }

    if (id === req.user!.userId) {
      res.status(400).json({ success: false, message: 'Cannot delete your own admin account' });
      return;
    }

    const result = await collections.users().deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    console.error('Admin delete user error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete user' });
  }
});

// All Equipment (Pending, Approved, Rejected)
router.get('/equipment', async (_req: AuthRequest, res: Response) => {
  try {
    const items = await collections.equipment().find({}).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, data: items });
  } catch (error) {
    console.error('Admin get equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to load equipment' });
  }
});

// Approve / Reject Equipment
router.patch('/equipment/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const { status } = req.body;
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid equipment ID' });
      return;
    }

    if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid equipment status' });
      return;
    }

    const updated = await collections.equipment().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      res.status(404).json({ success: false, message: 'Equipment not found' });
      return;
    }

    res.json({ success: true, message: `Equipment marked as ${status}`, data: updated });
  } catch (error) {
    console.error('Admin equipment status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update equipment status' });
  }
});

// All Rentals
router.get('/rentals', async (_req: AuthRequest, res: Response) => {
  try {
    const bookings = await collections.bookings().find({}).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, data: bookings });
  } catch (error) {
    console.error('Admin get rentals error:', error);
    res.status(500).json({ success: false, message: 'Failed to load rentals' });
  }
});

// Admin Analytics
router.get('/analytics', async (_req: AuthRequest, res: Response) => {
  try {
    const [
      totalUsers,
      totalEquipment,
      totalBookings,
      pendingApprovals,
      completedRentals,
      revenueAgg,
      monthlyBookingsAgg,
    ] = await Promise.all([
      collections.users().countDocuments(),
      collections.equipment().countDocuments(),
      collections.bookings().countDocuments(),
      collections.equipment().countDocuments({ status: 'Pending' }),
      collections.bookings().countDocuments({ bookingStatus: 'Completed' }),
      collections
        .payments()
        .aggregate([
          { $match: { status: 'succeeded' } },
          { $group: { _id: null, totalRevenue: { $sum: '$amount' } } },
        ])
        .toArray(),
      collections
        .bookings()
        .aggregate([
          {
            $group: {
              _id: {
                year: { $year: '$createdAt' },
                month: { $month: '$createdAt' },
              },
              bookings: { $sum: 1 },
              revenue: {
                $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0] },
              },
            },
          },
          { $sort: { '_id.year': 1, '_id.month': 1 } },
          { $limit: 12 },
        ])
        .toArray(),
    ]);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyStats = monthlyBookingsAgg.map((item) => ({
      month: `${monthNames[(item._id.month - 1) % 12]} ${item._id.year}`,
      bookings: item.bookings,
      revenue: Number(item.revenue.toFixed(2)),
    }));

    res.json({
      success: true,
      data: {
        totalUsers,
        totalEquipment,
        totalBookings,
        pendingApprovals,
        completedRentals,
        totalRevenue: Number((revenueAgg[0]?.totalRevenue || 0).toFixed(2)),
        monthlyStats,
      },
    });
  } catch (error) {
    console.error('Admin analytics error:', error);
    res.status(500).json({ success: false, message: 'Failed to load admin analytics' });
  }
});

export default router;
