import { Request, Response, NextFunction } from 'express';
import { verifyJwtToken, JwtPayload } from '../utils/jwt.js';

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

/**
 * Verifies JWT access token from Authorization header (Bearer) or httpOnly cookie.
 */
export function verifyToken(req: AuthRequest, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const cookieToken = req.cookies?.accessToken as string | undefined;
    const token = bearerToken || cookieToken;

    if (!token) {
      res.status(401).json({ success: false, message: 'Unauthorized: Access token is missing' });
      return;
    }

    const decoded = verifyJwtToken(token);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired token' });
  }
}

/**
 * Ensures the authenticated user has Customer (Renter) role.
 * Admins may also inspect if needed, or strictly Customer/Admin?
 * Challenge 2: "Renters, Equipment Owners, and Admins can only access the routes and perform the actions permitted for their roles."
 */
export function verifyRenter(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (req.user.role !== 'Customer') {
    res.status(403).json({ success: false, message: 'Forbidden: Customer (Renter) access required' });
    return;
  }
  next();
}

/**
 * Ensures the authenticated user has Owner role.
 */
export function verifyOwner(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (req.user.role !== 'Owner') {
    res.status(403).json({ success: false, message: 'Forbidden: Owner access required' });
    return;
  }
  next();
}

/**
 * Ensures the authenticated user has Admin role.
 */
export function verifyAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (req.user.role !== 'Admin') {
    res.status(403).json({ success: false, message: 'Forbidden: Admin access required' });
    return;
  }
  next();
}

/**
 * Allows either Owner or Admin (e.g. for shared equipment update/delete checks).
 */
export function verifyOwnerOrAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (req.user.role !== 'Owner' && req.user.role !== 'Admin') {
    res.status(403).json({ success: false, message: 'Forbidden: Owner or Admin access required' });
    return;
  }
  next();
}
