import { Router, Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { collections } from '../config/db.js';
import {
  verifyToken,
  verifyOwner,
  verifyOwnerOrAdmin,
  AuthRequest,
} from '../middlewares/auth.js';

const router = Router();

// Public: 6 featured approved equipment items using MongoDB .limit(6)
router.get('/featured', async (_req: Request, res: Response) => {
  try {
    const items = await collections
      .equipment()
      .find({ status: 'Approved' })
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray();

    res.json({ success: true, data: items });
  } catch (error) {
    console.error('Featured equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to load featured equipment' });
  }
});

// Public: All approved equipment with server-side search, filtering, sorting, and pagination
router.get('/', async (req: Request, res: Response) => {
  try {
    const {
      search = '',
      category = '',
      rentalType = '',
      minPrice,
      maxPrice,
      availability = '',
      sort = 'recent',
      page = '1',
      limit = '9',
    } = req.query;

    const filter: Record<string, any> = { status: 'Approved' };

    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { location: regex }, { category: regex }];
    }

    if (category && String(category) !== 'All') {
      filter.category = String(category);
    }

    if (rentalType && String(rentalType) !== 'All') {
      filter.rentalType = String(rentalType);
    }

    if (minPrice || maxPrice) {
      filter.rentalPrice = {};
      if (minPrice && !isNaN(Number(minPrice))) {
        filter.rentalPrice.$gte = Number(minPrice);
      }
      if (maxPrice && !isNaN(Number(maxPrice))) {
        filter.rentalPrice.$lte = Number(maxPrice);
      }
    }

    if (availability === 'available') {
      filter.availableQuantity = { $gt: 0 };
    } else if (availability === 'unavailable') {
      filter.availableQuantity = { $lte: 0 };
    }

    let sortQuery: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === 'price_asc') sortQuery = { rentalPrice: 1 };
    else if (sort === 'price_desc') sortQuery = { rentalPrice: -1 };
    else if (sort === 'recent') sortQuery = { createdAt: -1 };

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(String(limit), 10) || 9));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      collections.equipment().find(filter).sort(sortQuery).skip(skip).limit(limitNum).toArray(),
      collections.equipment().countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error('Get all equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch equipment list' });
  }
});

// Owner: Get equipment listed by the logged-in owner
router.get('/owner/my-equipment', verifyToken, verifyOwner, async (req: AuthRequest, res: Response) => {
  try {
    const items = await collections
      .equipment()
      .find({ ownerId: new ObjectId(req.user!.userId) })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ success: true, data: items });
  } catch (error) {
    console.error('Owner equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch owner equipment' });
  }
});

// Private: Equipment Details Page
router.get('/:id', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid equipment ID' });
      return;
    }

    const item = await collections.equipment().findOne({ _id: new ObjectId(id) });
    if (!item) {
      res.status(404).json({ success: false, message: 'Equipment not found' });
      return;
    }

    const fav = await collections.favorites().findOne({
      userId: new ObjectId(req.user!.userId),
      equipmentId: item._id,
    });

    res.json({ success: true, data: { ...item, isFavorite: Boolean(fav) } });
  } catch (error) {
    console.error('Equipment details error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch equipment details' });
  }
});

// Owner: Add new equipment (defaults to Pending status)
router.post('/', verifyToken, verifyOwner, async (req: AuthRequest, res: Response) => {
  try {
    const {
      name,
      description,
      category,
      location,
      rentalPrice,
      rentalType,
      availableQuantity,
      condition,
      brand,
      model,
      image,
      terms,
    } = req.body;

    if (!name || !description || !category || !location || !rentalPrice || !rentalType || !image) {
      res.status(400).json({ success: false, message: 'All required equipment fields must be provided' });
      return;
    }

    const owner = await collections.users().findOne({ _id: new ObjectId(req.user!.userId) });
    const now = new Date();

    const newEquipment = {
      name: String(name).trim(),
      description: String(description).trim(),
      category,
      location: String(location).trim(),
      rentalPrice: Number(rentalPrice),
      rentalType,
      availableQuantity: Math.max(0, Number(availableQuantity) || 1),
      condition: String(condition || 'Excellent').trim(),
      brand: String(brand || 'Generic').trim(),
      model: String(model || 'Standard').trim(),
      image: String(image).trim(),
      terms: String(terms || 'Standard rental terms apply. Return equipment in original condition.').trim(),
      status: 'Pending' as const,
      ownerId: new ObjectId(req.user!.userId),
      ownerName: owner?.name || req.user!.name,
      ownerEmail: owner?.email || req.user!.email,
      ownerPhoto: owner?.photo || '',
      createdAt: now,
      updatedAt: now,
    };

    const result = await collections.equipment().insertOne(newEquipment);
    res.status(201).json({
      success: true,
      message: 'Equipment submitted for admin approval',
      data: { ...newEquipment, _id: result.insertedId },
    });
  } catch (error) {
    console.error('Create equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to add equipment' });
  }
});

// Owner (own item) or Admin (any item): Update equipment
router.patch('/:id', verifyToken, verifyOwnerOrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid equipment ID' });
      return;
    }

    const existing = await collections.equipment().findOne({ _id: new ObjectId(id) });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Equipment not found' });
      return;
    }

    if (req.user!.role === 'Owner' && existing.ownerId.toString() !== req.user!.userId) {
      res.status(403).json({ success: false, message: 'Forbidden: You can only update your own equipment' });
      return;
    }

    const allowedFields = [
      'name',
      'description',
      'category',
      'location',
      'rentalPrice',
      'rentalType',
      'availableQuantity',
      'condition',
      'brand',
      'model',
      'image',
      'terms',
    ];

    const updates: Record<string, any> = { updatedAt: new Date() };
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (field === 'rentalPrice' || field === 'availableQuantity') {
          updates[field] = Number(req.body[field]);
        } else {
          updates[field] = req.body[field];
        }
      }
    }

    if (req.user!.role === 'Admin' && req.body.status) {
      updates.status = req.body.status;
    }

    const updated = await collections.equipment().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updates },
      { returnDocument: 'after' }
    );

    res.json({ success: true, message: 'Equipment updated successfully', data: updated });
  } catch (error) {
    console.error('Update equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to update equipment' });
  }
});

// Owner (own item) or Admin (any item): Delete equipment
router.delete('/:id', verifyToken, verifyOwnerOrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid equipment ID' });
      return;
    }

    const existing = await collections.equipment().findOne({ _id: new ObjectId(id) });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Equipment not found' });
      return;
    }

    if (req.user!.role === 'Owner' && existing.ownerId.toString() !== req.user!.userId) {
      res.status(403).json({ success: false, message: 'Forbidden: You can only delete your own equipment' });
      return;
    }

    await collections.equipment().deleteOne({ _id: new ObjectId(id) });
    await collections.favorites().deleteMany({ equipmentId: new ObjectId(id) });

    res.json({ success: true, message: 'Equipment deleted successfully' });
  } catch (error) {
    console.error('Delete equipment error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete equipment' });
  }
});

export default router;
