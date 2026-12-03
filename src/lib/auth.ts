import { betterAuth } from 'better-auth';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { getDB } from '../config/db.js';

/**
 * Better Auth server instance.
 * Must be called after connectDB() so getDB() returns a valid Db instance.
 */
export function createBetterAuth() {
  const db = getDB();
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET || 'equipgrid-dev-secret-change-in-production',
    baseURL: process.env.BETTER_AUTH_URL || process.env.SERVER_URL || 'http://localhost:5000',
    basePath: '/api/auth',

    database: mongodbAdapter(db, {
      usePlural: true,
      transaction: false,
    }),

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },

    ...(googleClientId && googleClientSecret
      ? {
          socialProviders: {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          },
        }
      : {}),

    user: {
      additionalFields: {
        role: {
          type: 'string',
          defaultValue: 'Customer',
          input: true,
        },
        photo: {
          type: 'string',
          defaultValue: '',
        },
        phone: {
          type: 'string',
          defaultValue: '',
        },
        address: {
          type: 'string',
          defaultValue: '',
        },
        provider: {
          type: 'string',
          defaultValue: 'credentials',
          input: false,
        },
      },
    },

    databaseHooks: {
      user: {
        create: {
          before: async (userData) => {
            // Security: Public sign-up may only create Customer or Owner (never Admin)
            const requestedRole = (userData as any).role;
            const safeRole = requestedRole === 'Owner' ? 'Owner' : 'Customer';
            const imageOrPhoto = (userData as any).photo || (userData as any).image || '';
            return {
              data: {
                ...userData,
                role: safeRole,
                photo: imageOrPhoto,
                phone: (userData as any).phone || '',
                address: (userData as any).address || '',
                provider: (userData as any).provider || 'credentials',
              },
            };
          },
        },
      },
    },

    trustedOrigins: [
      process.env.CLIENT_URL || 'http://localhost:3000',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ],
  });
}

let _auth: ReturnType<typeof createBetterAuth> | null = null;

export function getAuth(): ReturnType<typeof createBetterAuth> {
  if (!_auth) {
    _auth = createBetterAuth();
  }
  return _auth;
}
