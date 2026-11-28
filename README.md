# EquipGrid — Equipment Rental Platform (Server)

**Live API URL:** `https://your-server-deployment-url.com`  
**Client Repository:** `https://github.com/your-username/equipgrid-client`

## Purpose
EquipGrid is a full-stack equipment rental marketplace backend built with Express.js, TypeScript, and MongoDB. It powers role-based authentication (`Customer`, `Owner`, `Admin`), server-side equipment search/filtering/sorting/pagination, Stripe Checkout payments, automated booking lifecycle management, and real-time analytics for Owners and Admins.

## Key Features
- **JWT & Role-Based Access Control (RBAC):** Custom Express middlewares (`verifyToken`, `verifyRenter`, `verifyOwner`, `verifyAdmin`, `verifyOwnerOrAdmin`) protecting all private endpoints.
- **Google Social & Email/Password Authentication:** Password hashing with `bcryptjs`, validation rules, and Google OAuth user provisioning (defaulting to `Customer` role).
- **Server-Side Search, Filter & Pagination:** Dynamic MongoDB queries for equipment name, location, category, rental type, price range, availability, and sorting.
- **Stripe Checkout & Payment Recording:** Secure Stripe Checkout session creation, verification, automatic booking confirmation, and transaction logging in the `payments` collection.
- **Admin & Owner Analytics:** MongoDB aggregation pipelines calculating revenue, earnings, pending approvals, completed rentals, and monthly trends.
- **Automated Cron Jobs & Email Alerts:** Hourly `node-cron` task transitioning expired rentals to `Completed` and restoring equipment availability, plus `nodemailer` booking confirmation emails.

## NPM Packages Used
- `express` — Web framework
- `mongodb` — Official MongoDB Node.js driver
- `jsonwebtoken` — JWT signing & verification
- `bcryptjs` — Password hashing
- `stripe` — Stripe Checkout payment gateway
- `cors` — Cross-Origin Resource Sharing
- `cookie-parser` — Cookie parsing for JWT sessions
- `dotenv` — Environment variable management
- `node-cron` — Scheduled booking status updates
- `nodemailer` — Automated email notifications
- `typescript`, `tsx` — TypeScript compilation and runtime

## Environment Variables
Copy `.env.example` to `.env` and configure:
- `PORT`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `STRIPE_SECRET_KEY`, `SMTP_*`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

## Scripts
- `npm run dev` — Start development server with hot reload
- `npm run build` — Compile TypeScript to `dist/`
- `npm start` — Run compiled production server
- `npm run seed` — Seed Admin, Demo Owner, Demo Customer, and sample approved equipment
