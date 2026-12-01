# Pay Gateway backend

This folder contains the standalone API and MongoDB connection for Pay Gateway. The mobile app remains in `pay-gateway-app`.

## Requirements

- Node.js 20.19 or newer
- A running MongoDB instance, local or hosted

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to your local MongoDB or Atlas connection string and replace `AUTH_TOKEN_SECRET` with a random secret of at least 32 characters (for example, generate one with `openssl rand -base64 48`). Keep real credentials out of source control.
4. Start the API with `npm run dev`.
5. Check `http://localhost:4000/api/health`.

Authentication:

- `POST /api/auth/register` and `POST /api/auth/login` accept an email address or mobile number as the identifier.
- `GET /api/auth/me` returns the authenticated user.

All data routes below require the user's bearer token and scope reads/writes to that account:

- `POST /api/payment-orders` accepts `{ "amount": 249.50 }`, creates a UPI payment order with a 30-minute SMS-matching window, and returns a UPI URI and QR image data URL. `GET /api/payment-orders` lists the account's recent orders; `GET /api/payment-orders/:id` returns an active order's QR. A shared direct-UPI QR cannot be remotely revoked; a payment made after the matching window will not auto-match.
- Configure `UPI_MERCHANT_VPA` and `UPI_MERCHANT_NAME` in the backend `.env` before creating UPI QRs. These are backend-only settings; do not put them in Expo `EXPO_PUBLIC_*` variables. An active amount can be used by only one order at a time across the configured merchant account; the API rejects duplicates rather than silently changing the amount.
- `GET /api/dashboard` and `GET /api/wallet` return per-account totals and recent activity.
- `GET /api/transactions` and `GET /api/transactions/:id` return saved payment alerts.
- `POST /api/transactions/sms-sync` accepts parsed metadata from a user-confirmed manual SMS sync. It stores only sender ID, amount, direction, timestamp, and optional reference; raw SMS text and OTPs are not persisted. Repeated source IDs are deduplicated.
- `POST /api/transactions/notification-sync` accepts parsed metadata from authorized Android payment-app notifications. It validates each app package against `authorizedNotificationApps`, stores no notification text, and uses the same unverified order-candidate matching as SMS.
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, and `POST /api/notifications/read-all` manage in-app alerts.
- `GET/PUT /api/monitor/settings` persists each user's SMS sender allowlist and selected Android notification app package allowlist. `GET/PUT /api/settings` persists in-app notification preferences.

SMS- and notification-derived transactions are always marked unverified. An exact-amount credit alert received within an order's active time window can change the order to `sms_candidate`; it never marks the order paid. Verify receipt directly in the merchant's bank/UPI account before fulfilling an order. The wallet endpoint intentionally returns `verifiedBalance: null`; device alerts cannot establish a real bank balance or independently confirm a payment. These UPI QR codes initiate payment to the configured UPI ID; they are not a payment-gateway/acquirer integration and do not provide settlement verification.

Passwords are stored as scrypt hashes; authentication tokens expire after seven days. User records contain a name and one email/mobile identifier only.

For the mobile app, set `EXPO_PUBLIC_API_URL` to the reachable API base URL (for example, `http://10.0.2.2:4000` for an Android emulator or your computer's LAN IP for a physical device). Never put the backend token secret in the app.
