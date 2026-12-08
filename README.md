# BaytiBite — Homemade Food Delivery & Cloud Kitchen App

BaytiBite connects customers with home cooks and small cloud kitchens. Customers browse home-cooked meals, order them, pay cash on delivery or by card, and track each order until it arrives. Administrators run the catalog, orders, riders, payments, reviews and customer support from the same mobile app.

Built for **26CSCI38H Mobile Application Development** at The British University in Egypt, Group 23.

| Member | ID | Frontend | Backend / database |
|---|---|---|---|
| Shahd Ayman Salem | 248795 | Authentication and recovery, Home, Meal Details, Kitchen Profile, Settings; admin catalog, meals, kitchens and categories | Authentication policy, OTP, passwords and recovery; catalog; authentication and catalog migrations; account maintenance scripts |
| Mohamed Ahmed Mousa | 241348 | Cart, Checkout, Addresses; support and FAQs; customer and admin profiles; legal pages | Account, email, feature APIs, support, security and rate limits; schema, preferences, support and security migrations |
| Mohamed Mokhtar | 241500 | Search, Favorites, order history and tracking, payments and reviews; admin dashboard, orders, customers, riders, payments, reviews, delivery settings and More | Admin, delivery, payments, reviews and server; reviews, delivery, admin and payment migrations; seed script |

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Data model](#data-model)
- [Google API and device feature](#google-api-and-device-feature)
- [Security](#security)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [API overview](#api-overview)
- [Testing](#testing)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)
- [Further documentation](#further-documentation)

---

## Features

### Customer

- **Account:** sign up, verify the email with a six-digit code, log in, log out, reset a forgotten password with an emailed code, and change a known password.
- **Discover meals:** see featured and popular meals on Home, then search and filter by cuisine and maximum price.
- **Meal and kitchen details:** price, description, ingredients, rating and reviews, plus each kitchen's profile and menu.
- **Favorites:** save meals and return to them later.
- **Cart and checkout:** add meals, change quantities, pick a saved address and a payment method, then confirm. The server calculates the total and the delivery estimate.
- **Addresses:** add, edit and delete saved addresses, or fill one in from the phone's location ([Google API and device feature](#google-api-and-device-feature)).
- **Payments:** cash on delivery, or online card through Paymob when the server has it configured. Customers can see their own payment history.
- **Orders:** track an order through Confirmed → Preparing → Out for delivery → Delivered, see the assigned rider, browse past orders page by page, and reorder.
- **Reviews:** rate and review meals from delivered orders, then edit or delete the review.
- **Profile and settings:** edit name and phone, see verification status, choose email preferences, and read the privacy policy and terms.
- **Support:** read FAQs, open a ticket (optionally linked to an order), message support, and close a ticket once it's resolved.

### Administrator

Administrator accounts can't be created from the app. They're provisioned on the server ([step 6 of Getting started](#6-create-an-administrator-account)).

- **Dashboard:** counts of customers, orders and meals, sales from delivered orders, payment totals and recent orders.
- **Orders:** search and filter every order, advance it to the next stage, and assign an available rider.
- **Catalog:** create and edit meals, kitchens and categories, and feature, disable or archive meals. Archiving keeps order history intact.
- **Customers:** search customer accounts.
- **Riders and delivery:** manage riders and set the delivery fee and estimated time range.
- **Payments:** see every payment with overall totals, and confirm cash once it's collected.
- **Reviews:** hide inappropriate reviews. The moderation is kept on record.
- **Support and FAQs:** reply to tickets, move them through Open → In progress → Resolved → Closed, and manage the published FAQs.
- **Admin profile:** edit account details, change the password and log out.

---

## Tech stack

| Layer | Technology |
|---|---|
| Mobile app | React Native 0.88, Expo SDK 58, Expo Router, TypeScript |
| Styling | NativeWind (Tailwind CSS for React Native) |
| Device | Expo Location (GPS), Expo SecureStore (encrypted token storage) |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL with Prisma ORM 6 (schema, client and migrations) |
| Authentication | bcrypt password hashes, JWT with server-side session revocation, HMAC-protected one-time codes |
| Email | Nodemailer (SMTP) |
| External services | Google Maps Geocoding API, Paymob (optional card payments), Redis (shared rate limits in production) |
| Testing | Node.js built-in test runner, Postman collection |

---

## Architecture

The app follows a **feature-specific MVVM** (Model–View–ViewModel) pattern. Screens only render and forward user actions. Every feature has its own ViewModel holding its state, validation and loading or error handling. All network calls go through services.

```
View (app/, src/components/)
   │  renders state, forwards user actions
   ▼
ViewModel (src/viewmodels/)  ── one per feature, e.g. useCartViewModel
   │  state, validation, loading/error, commands
   ▼
Repository / Provider (src/repositories/, src/providers/)
   │  shared application state and session coordination
   ▼
Services (src/services/)  ── REST calls, JWT handling, SecureStore
   │  HTTPS + JSON, Bearer token
   ▼
Express API (backend/src/)  ── auth, role and ownership checks, validation, transactions
   │
   ▼
Prisma ORM ──► PostgreSQL
```

| Layer | Location | Responsibility |
|---|---|---|
| View | `app/`, `src/components/` | Render UI and dispatch actions |
| ViewModel | `src/viewmodels/` | Feature state, validation, commands, loading and error handling |
| Model | `src/models/types.ts` | Typed data contracts |
| Repository / provider | `src/repositories/`, `src/providers/` | Shared application state and session coordination |
| Services | `src/services/` | REST calls and token handling |
| Backend / data | `backend/src/`, `backend/prisma/` | Authorization, business rules, ORM and persistent records |

The backend is the single source of truth for business rules: prices, totals, allowed status changes and who may do what. Where the app needs to know which actions are available (for example, which status a support ticket can move to next), the API includes them in its response, so the app never keeps its own copy of the rules.

---

## Project structure

```
BaytiBite/
├── app/                          # Screens (Expo Router file-based routing)
│   ├── _layout.tsx               # Root navigator, role-based route protection
│   ├── index.tsx                 # Login
│   ├── signup.tsx, verify-email.tsx
│   ├── forgot-password.tsx, password-reset-otp.tsx, reset-password.tsx
│   ├── (tabs)/                   # Customer tabs: home, search, orders, profile
│   ├── (admin)/                  # Administrator screens: dashboard, orders, catalog,
│   │                             #   meals, kitchens, categories, riders, customers,
│   │                             #   payments, reviews, support, faqs, delivery-settings, profile
│   ├── meal/[id].tsx, kitchen/[id].tsx, tracking/[id].tsx
│   ├── cart.tsx, checkout.tsx, addresses.tsx, favorites.tsx, payments.tsx, review.tsx
│   ├── support*.tsx, support-ticket/[id].tsx
│   ├── settings.tsx, change-password.tsx, legal/[document].tsx
├── src/
│   ├── components/               # Shared UI (buttons, fields, images, list footers)
│   ├── viewmodels/               # One ViewModel per feature
│   ├── services/                 # API client and feature services
│   ├── repositories/             # Shared app state
│   ├── providers/                # App-wide providers
│   ├── models/types.ts           # TypeScript data contracts
│   └── utils/                    # Validation, error mapping, catalog helpers
├── backend/
│   ├── src/
│   │   ├── server.js             # Express app, routes, middleware, error handling
│   │   ├── security.js           # JWT, sessions, CORS, Helmet, production checks
│   │   ├── authPolicy.js, otp.js, password.js, passwordReset.js
│   │   ├── account.js, features.js, catalog.js, reviews.js
│   │   ├── delivery.js, payments.js, admin.js, support.js
│   │   ├── pagination.js, imageUrl.js, dbErrors.js
│   │   ├── email.js, rateLimits.js
│   └── prisma/
│       ├── schema.prisma         # Database schema (25 models)
│       ├── migrations/           # Migration history
│       ├── seed.js, catalog.json # Starter catalog
│       ├── provision-admin.js    # Create an administrator safely
│       ├── reset-local-password.js
│       └── integrity-preflight.js
├── tests/                        # Unit tests (+ tests/integration/)
├── BaytiBite_Backend_Tests.postman_collection.json
└── SECURITY_REMEDIATION_PHASE2.md
```

---

## Data model

PostgreSQL stores all business data through 25 Prisma models:

| Domain | Models |
|---|---|
| Accounts and authentication | User, AuthSession, Address, UserPreference, UserState, EmailVerificationChallenge, PasswordResetChallenge |
| Catalog, cart and orders | Kitchen, Category, Meal, Favorite, CartItem, Order, OrderItem |
| Payments and delivery | Payment, PaymentProviderEvent, DeliveryConfig, Rider, DeliveryAssignment, OrderStatusHistory |
| Support and reviews | SupportTicket, SupportMessage, FrequentlyAskedQuestion, Review, ReviewModeration |

Design points:

- Each order stores the price of every item at the moment it was ordered, so later price changes never alter past orders.
- Money is stored as whole Egyptian pounds (integers), so totals are exact.
- Database rules check quantities, prices, totals, ratings, message lengths and status values on every write.
- Records that form part of history (orders, payments, reviews, delivery and support records) can't be deleted while other records depend on them. When a customer deletes a review, it's hidden but kept on record.
- On the phone, only the login token is stored, encrypted with Expo SecureStore. Everything else comes from the server.

---

## Google API and device feature

**Device feature: location.** On **My Addresses**, *Use current location* asks for foreground location permission and checks that location services are on. It then reads the phone's coordinates with Expo Location.

**Google API: Maps Geocoding.** The app sends those coordinates to `GET /geocode?lat=…&lng=…`. The server calls the Google Geocoding API with its private key and returns a readable address, which fills in the address field. The key never reaches the app. If permission is refused, the request times out or Google returns no result, the app shows a clear message and the customer can still type the address.

---

## Security

| Area | What's in place |
|---|---|
| Credentials | bcrypt password hashes; strong-password policy (8+ characters, upper and lower case, digit, symbol) |
| Sessions | JWT with algorithm, issuer, audience and session-version checks; sessions stored server-side so logout and password changes revoke them |
| One-time codes | HMAC-protected, purpose-specific, 5-minute expiry, attempt limits, resend cooldown, single-use |
| API | Role and ownership checks on every protected route, CORS allowlist, Helmet headers, size-limited request bodies, rate limiting (Redis-backed in production), sanitized logs |
| Payments | Server-calculated totals, transactional checkout, verified Paymob webhooks with duplicate-event protection |
| Data | Transactions, foreign keys, database integrity rules, bounded and paginated lists, historical records preserved, conflict-safe support ticket updates |
| Images | Only public `https://` image addresses are accepted (no private-network or local addresses), with an optional approved-host list |

[`SECURITY_REMEDIATION_PHASE2.md`](SECURITY_REMEDIATION_PHASE2.md) has the full Phase 2 security work, test evidence and remaining risks.

---

## Getting started

### Prerequisites

- **Node.js 20 or newer** (developed on Node 22) and npm
- **PostgreSQL 14 or newer**
- **Expo Go** on an Android or iOS phone, or an emulator or simulator
- An SMTP account for sending emails (for example, a Gmail app password)
- A Google Maps Platform API key with the **Geocoding API** enabled (needed only for "Use current location")

### 1. Clone and install

```bash
git clone https://github.com/shahdaayman/BaytiBite-Mobile-Development-Phase-2.git
cd BaytiBite-Mobile-Development-Phase-2
npm install
cd backend && npm install
```

### 2. Create the database

```sql
CREATE DATABASE baytibite;
```

### 3. Configure the backend

```bash
cd backend
cp .env.example .env
```

Fill in `backend/.env` ([Environment variables](#environment-variables)). Generate fresh secrets for `JWT_SECRET` and `OTP_HMAC_SECRET`, for example:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 4. Apply migrations and generate the Prisma client

```bash
npx prisma migrate deploy
npx prisma generate
```

### 5. (Optional) Load the starter catalog

```bash
npm run seed
```

### 6. Create an administrator account

Run this in an interactive terminal; it asks for the password without showing it:

```bash
npm run provision-admin -- admin@example.com "Admin Name" "+201000000000"
```

### 7. Start the backend

```bash
npm start
```

The API listens on `PORT` (default `4000`).

### 8. Configure and start the app

In the project root:

```bash
cp .env.example .env
```

Set `EXPO_PUBLIC_API_URL` to an address your phone can reach. Use your computer's local network IP, not `localhost`, for example `http://192.168.1.100:4000`. Then:

```bash
npx expo start
```

Scan the QR code with Expo Go, or press `a` (Android) or `i` (iOS).

---

