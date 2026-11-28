import { ObjectId } from 'mongodb';

export type UserRole = 'Customer' | 'Owner' | 'Admin';

export interface UserDoc {
  _id?: ObjectId;
  name: string;
  email: string;
  password?: string;
  photo: string;
  role: UserRole;
  phone?: string;
  address?: string;
  provider?: 'credentials' | 'google';
  createdAt: Date;
  updatedAt: Date;
}

export type EquipmentCategory =
  | 'Construction Equipment'
  | 'Photography Equipment'
  | 'Vehicles & Transportation'
  | 'Agriculture Equipment'
  | 'Electronics'
  | 'Event Equipment';

export type RentalType = 'Daily' | 'Weekly' | 'Monthly';
export type EquipmentStatus = 'Pending' | 'Approved' | 'Rejected';

export interface EquipmentDoc {
  _id?: ObjectId;
  name: string;
  description: string;
  category: EquipmentCategory;
  location: string;
  rentalPrice: number;
  rentalType: RentalType;
  availableQuantity: number;
  condition: string;
  brand: string;
  model: string;
  image: string;
  terms: string;
  status: EquipmentStatus;
  ownerId: ObjectId;
  ownerName: string;
  ownerEmail: string;
  ownerPhoto?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type BookingStatus = 'Pending' | 'Confirmed' | 'Active' | 'Completed' | 'Cancelled';

export interface BookingDoc {
  _id?: ObjectId;
  equipmentId: ObjectId;
  equipmentName: string;
  equipmentImage: string;
  rentalType: RentalType;
  unitPrice: number;
  customerId: ObjectId;
  customerName: string;
  customerEmail: string;
  ownerId: ObjectId;
  ownerName: string;
  ownerEmail: string;
  startDate: Date;
  endDate: Date;
  quantity: number;
  contactNumber: string;
  deliveryAddress: string;
  additionalNotes?: string;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  stripeSessionId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentDoc {
  _id?: ObjectId;
  bookingId: ObjectId;
  customerId: ObjectId;
  customerEmail: string;
  ownerId: ObjectId;
  equipmentId: ObjectId;
  equipmentName: string;
  amount: number;
  currency: string;
  stripeSessionId: string;
  paymentIntentId?: string;
  status: 'succeeded' | 'failed';
  createdAt: Date;
}

export interface FavoriteDoc {
  _id?: ObjectId;
  userId: ObjectId;
  equipmentId: ObjectId;
  createdAt: Date;
}
