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

## Website REST checkout (direct UPI, unverified status only)

This checkout API is for a website you control. It creates a direct UPI QR against the configured merchant VPA; it is **not** a payment gateway integration. SMS/app notifications can only produce an unverified `candidate`, never a `paid`/`success` result. Do not automatically deliver goods or services based on a candidate. Verified automatic fulfillment requires a payment provider/bank webhook with signature verification.

Configure these backend-only environment variables on Render:

- `MERCHANT_API_KEY`: a random secret of at least 32 characters. Generate one with `openssl rand -hex 32`. Keep it only on your website server and in the backend environment; never put it in browser JavaScript.
- `MERCHANT_USER_ID`: the MongoDB `_id` of the same Pay Gateway account whose Android app syncs selected payment notifications. Obtain it from the authenticated `GET /api/auth/me` response's `user.id`.
- `CORS_ORIGINS`: comma-separated exact website origins, for example `https://shop.example.com,https://www.shop.example.com`, so browser status polling is allowed.
- `UPI_MERCHANT_VPA` and `UPI_MERCHANT_NAME`: the receiving UPI account settings.

### Create a checkout order

The website's **server** calls `POST /api/merchant/orders` with `x-api-key` and JSON `{ "amount": 249.50, "merchantOrderId": "shop-order-123" }`. `merchantOrderId` is required, must be unique per website order, and makes retried requests idempotent. The amount is the website's original order total. To make concurrent same-price orders distinguishable, this direct-UPI flow adds a disclosed ₹0.01–₹0.99 adjustment. The response includes both `baseAmount` and the final payable `amount`; show the final amount to the buyer before they pay. There are at most 99 adjustment slots for a given base amount, and active amounts are unique across this merchant VPA. If no slot is free, the endpoint responds `409`; use a real gateway for larger payment volume rather than increasing an undisclosed charge.

Example server-side request:

```js
const response = await fetch('https://YOUR-API.onrender.com/api/merchant/orders', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': process.env.PAY_GATEWAY_MERCHANT_API_KEY,
  },
  body: JSON.stringify({
    amount: 249.50,
    merchantOrderId: 'shop-order-123',
  }),
});
if (!response.ok) throw new Error(`Checkout order creation failed: ${response.status}`);
const checkout = await response.json();
// Return checkout to your own website frontend. Never expose the API key.
```

The response contains `orderId`, `referenceId`, `baseAmount`, `adjustment`, final `amount`, `upiUri`, `qrCodeDataUrl`, `checkoutToken`, `expiresAt`, and `statusUrl`. On mobile, open `upiUri` after a user tap; on desktop, display `qrCodeDataUrl`. Start the checkout timer from `expiresAt`.

The authenticated app endpoint `GET /api/payment-orders?source=website` lists the latest 100 website orders, including the original total, unique adjustment, payable amount, website order ID, and match status. The app shows these in its separate **Website orders** screen and refreshes the list while that screen is open.

### Poll the candidate status

The browser can poll `GET /api/checkout/orders/{orderId}` every few seconds with the returned `x-checkout-token` header. The token is read-only and scoped to one order; keep it private to that checkout. Polling returns `pending`, `candidate`, or `expired`, plus `paymentVerified: false` and `canFulfill: false`. `candidate` means an SMS/selected-app alert matched the amount and time window; it is **not** proof the money settled. The API intentionally never reports payment success for these alerts.

```js
const response = await fetch(`${apiBase}${checkout.statusUrl}`, {
  headers: { 'x-checkout-token': checkout.checkoutToken },
});
const status = await response.json();
if (status.status === 'candidate') {
  // Show “payment alert detected — verify manually”; do not auto-fulfill.
}
```

The merchant API key is server-to-server only. Browser polling is read-only and uses the per-order checkout token. Keep `CORS_ORIGINS` limited to your website origins. Never trust a browser-supplied order amount: calculate the amount from the order in your own backend.

Passwords are stored as scrypt hashes; authentication tokens expire after seven days. User records contain a name and one email/mobile identifier only.

For the mobile app, set `EXPO_PUBLIC_API_URL` to the reachable API base URL (for example, `http://10.0.2.2:4000` for an Android emulator or your computer's LAN IP for a physical device). Never put the backend token secret in the app.
