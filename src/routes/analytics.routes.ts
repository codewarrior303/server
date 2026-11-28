import { Router, Response } from 'express';
import { ObjectId } from 'mongodb';
import { collections } from '../config/db.js';
import { verifyToken, verifyOwner, AuthRequest } from '../middlewares/auth.js';

const router = Router();

router.get('/owner', verifyToken, verifyOwner, async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = new ObjectId(req.user!.userId);

    const [totalListedEquipment, totalBookings, completedRentals, earningsAgg, monthlyEarningsAgg] =
      await Promise.all([
        collections.equipment().countDocuments({ ownerId }),
        collections.bookings().countDocuments({ ownerId }),
        collections.bookings().countDocuments({ ownerId, bookingStatus: 'Completed' }),
        collections
          .payments()
          .aggregate([
            { $match: { ownerId, status: 'succeeded' } },
            { $group: { _id: null, totalEarnings: { $sum: '$amount' } } },
          ])
          .toArray(),
        collections
          .payments()
          .aggregate([
            { $match: { ownerId, status: 'succeeded' } },
            {
              $group: {
                _id: {
                  year: { $year: '$createdAt' },
                  month: { $month: '$createdAt' },
                },
                earnings: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            { $limit: 12 },
          ])
          .toArray(),
      ]);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyEarnings = monthlyEarningsAgg.map((item) => ({
      month: `${monthNames[(item._id.month - 1) % 12]} ${item._id.year}`,
      earnings: Number(item.earnings.toFixed(2)),
      rentals: item.count,
    }));

    res.json({
      success: true,
      data: {
        totalListedEquipment,
        totalBookings,
        completedRentals,
        totalEarnings: Number((earningsAgg[0]?.totalEarnings || 0).toFixed(2)),
        monthlyEarnings,
      },
    });
  } catch (error) {
    console.error('Owner analytics error:', error);
    res.status(500).json({ success: false, message: 'Failed to load owner analytics' });
  }
});

export default router;
