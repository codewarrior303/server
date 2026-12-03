import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { connectDB } from './config/db.js';
import { getAuth } from './lib/auth.js';
import { toNodeHandler } from 'better-auth/node';
import authRoutes from './routes/auth.routes.js';
import equipmentRoutes from './routes/equipment.routes.js';
import favoritesRoutes from './routes/favorites.routes.js';
import bookingsRoutes from './routes/bookings.routes.js';
import adminRoutes from './routes/admin.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import { startBookingStatusCron } from './jobs/bookingCron.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:3000',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Lazy DB initialization for both Vercel serverless and local server
let initPromise: Promise<void> | null = null;
function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = connectDB().then(() => {
      getAuth();
      if (process.env.VERCEL !== '1') {
        startBookingStatusCron();
      }
    });
  }
  return initPromise;
}

app.use(async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

// Custom JWT auth routes (with body parsing scoped only to them)
const customAuthSubpaths = ['/register', '/login', '/me', '/profile', '/logout'];
app.use('/api/auth', (req: Request, res: Response, next: NextFunction) => {
  if (customAuthSubpaths.includes(req.path)) {
    express.json({ limit: '10mb' })(req, res, (err) => {
      if (err) return next(err);
      cookieParser()(req, res, () => authRoutes(req, res, next));
    });
    return;
  }
  next();
});

// Mount Better Auth BEFORE global express.json() so its request stream is untouched
app.all('/api/auth/*splat', (req: Request, res: Response) => {
  return toNodeHandler(getAuth())(req, res);
});

// Global body parsers for all other API routes
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Health endpoints
app.get('/', (_req: Request, res: Response) => {
  res.json({
    success: true,
    service: 'EquipGrid Equipment Rental API',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ success: true, status: 'ok' });
});

// Equipment & booking API routes
app.use('/api/equipment', equipmentRoutes);
app.use('/api/favorites', favoritesRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/analytics', analyticsRoutes);

// 404 Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

// Global Error Handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ success: false, message: err.message || 'Internal Server Error' });
});

// Start listening locally; on Vercel export default app is invoked by @vercel/node
if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`EquipGrid server running on http://localhost:${PORT}`);
  });

  ensureInitialized().catch((error) => {
    console.error('MongoDB / Better Auth initialization failed:', error.message || error);
  });
}

export default app;
