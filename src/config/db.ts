import { MongoClient, Db, Collection } from 'mongodb';
import {
  UserDoc,
  EquipmentDoc,
  BookingDoc,
  PaymentDoc,
  FavoriteDoc,
} from '../types/index.js';

let client: MongoClient | null = null;
let dbInstance: Db | null = null;

export async function connectDB(): Promise<Db> {
  if (dbInstance) return dbInstance;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not defined');
  }

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
  await client.connect();

  const dbName = new URL(uri.replace('mongodb+srv://', 'https://').replace('mongodb://', 'https://')).pathname.replace('/', '') || 'equipgrid';
  dbInstance = client.db(dbName);

  // Create helpful indexes idempotently
  await Promise.all([
    dbInstance.collection('users').createIndex({ email: 1 }, { unique: true }),
    dbInstance.collection('equipment').createIndex({ status: 1, category: 1 }),
    dbInstance.collection('equipment').createIndex({ name: 'text', location: 'text', category: 'text' }),
    dbInstance.collection('bookings').createIndex({ customerId: 1, createdAt: -1 }),
    dbInstance.collection('bookings').createIndex({ ownerId: 1, createdAt: -1 }),
    dbInstance.collection('favorites').createIndex({ userId: 1, equipmentId: 1 }, { unique: true }),
    dbInstance.collection('payments').createIndex({ stripeSessionId: 1 }, { unique: true }),
  ]).catch((err) => {
    console.warn('Index creation warning (non-fatal):', err.message);
  });

  console.log(`Connected to MongoDB database: ${dbName}`);
  return dbInstance;
}

export function getDB(): Db {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call connectDB() first.');
  }
  return dbInstance;
}

export const collections = {
  users: (): Collection<UserDoc> => getDB().collection<UserDoc>('users'),
  equipment: (): Collection<EquipmentDoc> => getDB().collection<EquipmentDoc>('equipment'),
  bookings: (): Collection<BookingDoc> => getDB().collection<BookingDoc>('bookings'),
  payments: (): Collection<PaymentDoc> => getDB().collection<PaymentDoc>('payments'),
  favorites: (): Collection<FavoriteDoc> => getDB().collection<FavoriteDoc>('favorites'),
};
