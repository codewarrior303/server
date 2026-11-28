import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { collections } from '../config/db.js';
import { signToken } from '../utils/jwt.js';
import { verifyToken, AuthRequest } from '../middlewares/auth.js';
import { UserRole } from '../types/index.js';

const router = Router();

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: (process.env.NODE_ENV === 'production' ? 'none' : 'lax') as 'none' | 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function sanitizeUser(user: any) {
  const { password, ...rest } = user;
  return { ...rest, _id: user._id?.toString() };
}

router.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, email, photo, password, role } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({ success: false, message: 'Name, email, and password are required' });
      return;
    }

    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    if (!hasUpper || !hasLower || password.length < 6) {
      res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters and include both uppercase and lowercase letters',
      });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await collections.users().findOne({ email: normalizedEmail });
    if (existing) {
      res.status(409).json({ success: false, message: 'An account with this email already exists' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    // Public registration only allows Customer or Owner (default Customer)
    const assignedRole: UserRole = role === 'Owner' ? 'Owner' : 'Customer';

    const now = new Date();
    const newUser = {
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      photo: photo?.trim() || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80',
      role: assignedRole,
      phone: '',
      address: '',
      provider: 'credentials' as const,
      createdAt: now,
      updatedAt: now,
    };

    const result = await collections.users().insertOne(newUser);
    const createdUser = { ...newUser, _id: result.insertedId };

    const token = signToken({
      userId: result.insertedId.toString(),
      email: createdUser.email,
      role: createdUser.role,
      name: createdUser.name,
    });

    res.cookie('accessToken', token, cookieOptions);
    res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      user: sanitizeUser(createdUser),
    });
  } catch (error: any) {
    console.error('Register error:', error);
    res.status(500).json({ success: false, message: 'Failed to register user' });
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await collections.users().findOne({ email: normalizedEmail });
    if (!user || !user.password) {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
      return;
    }

    const token = signToken({
      userId: user._id!.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.cookie('accessToken', token, cookieOptions);
    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Failed to login' });
  }
});

router.post('/google', async (req: Request, res: Response) => {
  try {
    const { name, email, photo } = req.body;
    if (!email) {
      res.status(400).json({ success: false, message: 'Google account email is required' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    let user = await collections.users().findOne({ email: normalizedEmail });

    if (!user) {
      const now = new Date();
      const newUser = {
        name: name?.trim() || normalizedEmail.split('@')[0],
        email: normalizedEmail,
        photo: photo?.trim() || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80',
        role: 'Customer' as UserRole, // Default role for Google login
        phone: '',
        address: '',
        provider: 'google' as const,
        createdAt: now,
        updatedAt: now,
      };
      const result = await collections.users().insertOne(newUser);
      user = { ...newUser, _id: result.insertedId };
    }

    const token = signToken({
      userId: user._id!.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.cookie('accessToken', token, cookieOptions);
    res.json({
      success: true,
      message: 'Google login successful',
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('Google login error:', error);
    res.status(500).json({ success: false, message: 'Failed to authenticate with Google' });
  }
});

router.get('/me', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const user = await collections.users().findOne({ _id: new ObjectId(req.user!.userId) });
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }
    res.json({ success: true, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch user profile' });
  }
});

router.patch('/profile', verifyToken, async (req: AuthRequest, res: Response) => {
  try {
    const { name, photo, phone, address } = req.body;
    const updates: Record<string, any> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = String(name).trim();
    if (photo !== undefined) updates.photo = String(photo).trim();
    if (phone !== undefined) updates.phone = String(phone).trim();
    if (address !== undefined) updates.address = String(address).trim();

    const result = await collections.users().findOneAndUpdate(
      { _id: new ObjectId(req.user!.userId) },
      { $set: updates },
      { returnDocument: 'after' }
    );

    if (!result) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: sanitizeUser(result),
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ success: false, message: 'Failed to update profile' });
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('accessToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });
  res.json({ success: true, message: 'Logged out successfully' });
});

export default router;
