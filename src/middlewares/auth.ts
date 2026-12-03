import { Request, Response, NextFunction } from 'express';
import { verifyJwtToken, JwtPayload } from '../utils/jwt.js';
import { getAuth } from '../lib/auth.js';
import { fromNodeHeaders } from 'better-auth/node';

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

/**
 * verifyToken – dual-mode:
 * 1. Checks Better Auth session (cookie-based, survives page reload).
 * 2. Falls back to JWT Bearer / httpOnly cookie for backwards-compat.
 *
 * This satisfies Challenge 2 requirements while maintaining session persistence.
 */
export async function verifyToken(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // ── 1. Try Better Auth session first ──────────────────────────────
    const auth = getAuth();
    const headers = fromNodeHeaders(req.headers);
    const session = await auth.api.getSession({ headers });

    if (session?.user) {
      const u = session.user as any;
      req.user = {
        userId: u.id,
        email: u.email,
        role: u.role || 'Customer',
        name: u.name,
      };
      return next();
    }

    // ── 2. Fall back to JWT Bearer / accessToken cookie ───────────────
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
 * verifyRenter – Customer role only (Challenge 2: verifyRenter)
 */
export function verifyRenter(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (req.user.role !== 'Customer') {
    res
      .status(403)
      .json({ success: false, message: 'Forbidden: Customer (Renter) access required' });
    return;
  }
  next();
}

/**
 * verifyOwner – Owner role only (Challenge 2: verifyOwner)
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
 * verifyAdmin – Admin role only (Challenge 2: verifyAdmin)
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
 * verifyOwnerOrAdmin – Owner OR Admin
 */
export function verifyOwnerOrAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (req.user.role !== 'Owner' && req.user.role !== 'Admin') {
    res
      .status(403)
      .json({ success: false, message: 'Forbidden: Owner or Admin access required' });
    return;
  }
  next();
}
