import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { connectDB, collections } from './config/db.js';
import { EquipmentDoc } from './types/index.js';

dotenv.config();

async function seed() {
  await connectDB();

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@equipgrid.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@1234';

  const now = new Date();

  let admin = await collections.users().findOne({ email: adminEmail });
  if (!admin) {
    const res = await collections.users().insertOne({
      name: 'EquipGrid Admin',
      email: adminEmail,
      password: await bcrypt.hash(adminPassword, 10),
      photo: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80',
      role: 'Admin',
      phone: '+1 (555) 100-2000',
      address: '100 Industrial Pkwy, Austin, TX',
      provider: 'credentials',
      createdAt: now,
      updatedAt: now,
    });
    admin = await collections.users().findOne({ _id: res.insertedId });
    console.log(`Created Admin user: ${adminEmail}`);
  }

  let owner = await collections.users().findOne({ email: 'owner@equipgrid.com' });
  if (!owner) {
    const res = await collections.users().insertOne({
      name: 'Marcus Vance',
      email: 'owner@equipgrid.com',
      password: await bcrypt.hash('Owner@1234', 10),
      photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
      role: 'Owner',
      phone: '+1 (555) 234-5678',
      address: '450 Fleet Depot Rd, Denver, CO',
      provider: 'credentials',
      createdAt: now,
      updatedAt: now,
    });
    owner = await collections.users().findOne({ _id: res.insertedId });
    console.log('Created Demo Owner user: owner@equipgrid.com / Owner@1234');
  }

  let customer = await collections.users().findOne({ email: 'customer@equipgrid.com' });
  if (!customer) {
    await collections.users().insertOne({
      name: 'Elena Rostova',
      email: 'customer@equipgrid.com',
      password: await bcrypt.hash('Customer@1234', 10),
      photo: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
      role: 'Customer',
      phone: '+1 (555) 987-6543',
      address: '88 Skyline Ave, Seattle, WA',
      provider: 'credentials',
      createdAt: now,
      updatedAt: now,
    });
    console.log('Created Demo Customer user: customer@equipgrid.com / Customer@1234');
  }

  const existingCount = await collections.equipment().countDocuments();
  if (existingCount === 0 && owner) {
    const sampleEquipment: Omit<EquipmentDoc, '_id'>[] = [
      {
        name: 'Caterpillar 308 CR Mini Excavator',
        description:
          'Compact radius hydraulic excavator engineered for urban trenching, utility work, and tight-access site grading with low fuel consumption.',
        category: 'Construction Equipment',
        location: 'Austin, TX',
        rentalPrice: 320,
        rentalType: 'Daily',
        availableQuantity: 3,
        condition: 'Like New',
        brand: 'Caterpillar',
        model: '308 CR Next Gen',
        image: 'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?w=900&q=80',
        terms: 'Valid operator license required. Fuel tank must be returned full. Insurance coverage included.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'RED V-RAPTOR 8K VV Cinema Camera Kit',
        description:
          'Full-frame 8K VV cinema camera package including 2x 2TB CFexpress cards, V-Mount batteries, and carbon matte box for commercial shoots.',
        category: 'Photography Equipment',
        location: 'Los Angeles, CA',
        rentalPrice: 450,
        rentalType: 'Daily',
        availableQuantity: 2,
        condition: 'Mint',
        brand: 'RED Digital Cinema',
        model: 'V-RAPTOR 8K VV',
        image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=900&q=80',
        terms: 'Production insurance certificate required before pickup. Sensor must remain capped during transit.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'Ford Transit Cargo High-Roof Van',
        description:
          'Spacious 148-inch wheelbase cargo van equipped with E-track tie-downs, ramp, and GPS fleet tracking for commercial logistics.',
        category: 'Vehicles & Transportation',
        location: 'Denver, CO',
        rentalPrice: 680,
        rentalType: 'Weekly',
        availableQuantity: 4,
        condition: 'Excellent',
        brand: 'Ford',
        model: 'Transit 250',
        image: 'https://images.unsplash.com/photo-1565043666747-69f6646db940?w=900&q=80',
        terms: 'Valid driver license & 25+ age requirement. 1,000 miles/week included.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'John Deere 5075E Utility Tractor',
        description:
          '75 HP 4WD utility tractor with front loader attachment, ideal for land clearing, hay handling, and seasonal field cultivation.',
        category: 'Agriculture Equipment',
        location: 'Des Moines, IA',
        rentalPrice: 1450,
        rentalType: 'Weekly',
        availableQuantity: 2,
        condition: 'Excellent',
        brand: 'John Deere',
        model: '5075E',
        image: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=900&q=80',
        terms: 'Delivery available within 60 miles. Clean hydraulic couplings before return.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'EcoFlow DELTA Pro 3600Wh Power Station',
        description:
          'Portable high-capacity LiFePO4 battery generator for remote field production, backup power, and off-grid job sites.',
        category: 'Electronics',
        location: 'Seattle, WA',
        rentalPrice: 95,
        rentalType: 'Daily',
        availableQuantity: 6,
        condition: 'Like New',
        brand: 'EcoFlow',
        model: 'DELTA Pro',
        image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=900&q=80',
        terms: 'Includes AC & solar charging cables. Keep unit dry and above freezing.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'QSC K12.2 Line Array & Mixer Bundle',
        description:
          'Complete 4000W dual-speaker PA system with Allen & Heath 16-channel digital mixer, stands, and XLR cabling for concerts & conferences.',
        category: 'Event Equipment',
        location: 'Chicago, IL',
        rentalPrice: 185,
        rentalType: 'Daily',
        availableQuantity: 5,
        condition: 'Excellent',
        brand: 'QSC',
        model: 'K12.2 Bundle',
        image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=900&q=80',
        terms: 'Indoor or covered outdoor use only. All cables must be coiled upon return.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'Genie GS-1930 Electric Scissor Lift',
        description:
          '19-foot platform height electric scissor lift with non-marking tires, ideal for indoor warehouse maintenance and electrical installation.',
        category: 'Construction Equipment',
        location: 'Phoenix, AZ',
        rentalPrice: 160,
        rentalType: 'Daily',
        availableQuantity: 3,
        condition: 'Good',
        brand: 'Genie',
        model: 'GS-1930',
        image: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=900&q=80',
        terms: 'MEWP certification recommended. Charge overnight after each shift.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: 'Sony FE 70-200mm f/2.8 GM OSS II + A7S III',
        description:
          'Low-light full-frame mirrorless video & sports photography bundle with G-Master telephoto lens and dual-slot CFexpress A cards.',
        category: 'Photography Equipment',
        location: 'New York, NY',
        rentalPrice: 140,
        rentalType: 'Daily',
        availableQuantity: 4,
        condition: 'Mint',
        brand: 'Sony',
        model: 'Alpha 7S III',
        image: 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=900&q=80',
        terms: 'Includes Pelican 1510 protective case. Return with all lens caps and batteries.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
      {
        name: '40x60ft Clear-Span Event Marquee Tent',
        description:
          'Heavy-duty anodized aluminum frame event tent with panoramic sidewalls and LED uplighting kit for weddings and corporate expos.',
        category: 'Event Equipment',
        location: 'Miami, FL',
        rentalPrice: 2200,
        rentalType: 'Monthly',
        availableQuantity: 2,
        condition: 'Like New',
        brand: 'Losberger',
        model: 'Uniflex 4060',
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?w=900&q=80',
        terms: 'Professional setup and teardown crew included in monthly rate.',
        status: 'Approved',
        ownerId: owner._id!,
        ownerName: owner.name,
        ownerEmail: owner.email,
        ownerPhoto: owner.photo,
        createdAt: now,
        updatedAt: now,
      },
    ];

    await collections.equipment().insertMany(sampleEquipment);
    console.log(`Seeded ${sampleEquipment.length} approved equipment items.`);
  }

  console.log('Seed completed successfully.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
