import { Router, Response } from 'express';
import { ObjectId } from 'mongodb';
import { collections } from '../config/db.js';
import { verifyToken, verifyRenter, AuthRequest } from '../middlewares/auth.js';

const router = Router();

router.get('/', verifyToken, verifyRenter, async (req: AuthRequest, res: Response) => {
  try {
    const userId = new ObjectId(req.user!.userId);
    const favs = await collections
      .favorites()
      .aggregate([
        { $match: { userId } },
        {
          $lookup: {
            from: 'equipment',
            localField: 'equipmentId',
            foreignField: '_id',
            as: 'equipment',
          },
        },
        { $unwind: '$equipment' },
        { $sort: { createdAt: -1 } },
      ])
      .toArray();

    res.json({ success: true, data: favs });
  } catch (error) {
    console.error('Get favorites error:', error);
    res.status(500).json({ success: false, message: 'Failed to load favorites' });
  }
});

router.post('/:equipmentId', verifyToken, verifyRenter, async (req: AuthRequest, res: Response) => {
  try {
    const equipmentId = String(req.params.equipmentId);
    if (!ObjectId.isValid(equipmentId)) {
      res.status(400).json({ success: false, message: 'Invalid equipment ID' });
      return;
    }

    const userId = new ObjectId(req.user!.userId);
    const eqId = new ObjectId(equipmentId);

    const existing = await collections.favorites().findOne({ userId, equipmentId: eqId });
    if (existing) {
      res.json({ success: true, message: 'Already in favorites', data: existing });
      return;
    }

    const doc = { userId, equipmentId: eqId, createdAt: new Date() };
    const result = await collections.favorites().insertOne(doc);
    res.status(201).json({
      success: true,
      message: 'Added to favorites',
      data: { ...doc, _id: result.insertedId },
    });
  } catch (error) {
    console.error('Add favorite error:', error);
    res.status(500).json({ success: false, message: 'Failed to add to favorites' });
  }
});

router.delete('/:equipmentId', verifyToken, verifyRenter, async (req: AuthRequest, res: Response) => {
  try {
    const equipmentId = String(req.params.equipmentId);
    if (!ObjectId.isValid(equipmentId)) {
      res.status(400).json({ success: false, message: 'Invalid equipment ID' });
      return;
    }

    await collections.favorites().deleteOne({
      userId: new ObjectId(req.user!.userId),
      equipmentId: new ObjectId(equipmentId),
    });

    res.json({ success: true, message: 'Removed from favorites' });
  } catch (error) {
    console.error('Remove favorite error:', error);
    res.status(500).json({ success: false, message: 'Failed to remove from favorites' });
  }
});

export default router;
