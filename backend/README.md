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

## APK release management

The backend root (`/`) serves a password-protected release manager. Configure `APK_MANAGEMENT_PASSWORD` in the backend deployment environment; leaving it blank disables management. Never commit the password or store it in the database. Set `PUBLIC_API_URL` to the public HTTPS backend origin so the mobile updater receives reachable APK URLs.

The manager saves release metadata in MongoDB and streams uploaded APKs to GridFS, avoiding MongoDB's per-document size limit. Upload a universal APK for both CPU architectures, or provide separate HTTPS ARM64/ARMv7 URLs. Publishing a release makes it active and `/api/app-update` returns it in the existing mobile-app response format; when no manual release is active, GitHub release lookup remains the fallback. Files are limited to 100 MB.

Set `KEEP_ALIVE_URL` in the Render environment to the public backend origin (for example, `https://my-own-payment-gateway.onrender.com`) to have the running backend ping its `/api/health` endpoint every 10 minutes. The GitHub Actions workflow also performs a best-effort scheduled health ping to help wake a sleeping free instance. Neither mechanism guarantees uninterrupted uptime; the backend's own timer cannot wake an instance that has already stopped.

Authentication:

- New accounts require an email address: call `POST /api/auth/register/request-otp` with `{ "email": "user@example.com" }`, then `POST /api/auth/register` with `{ "name": "...", "email": "...", "password": "...", "otp": "123456" }`. The account is created only after the email code is verified. Existing email and mobile accounts can continue to use `POST /api/auth/login`.
- `POST /api/auth/password-reset/request-otp` sends a reset code without revealing whether an email has an account. `POST /api/auth/password-reset` accepts `{ "email": "...", "otp": "123456", "password": "new-password" }`; the code is single-use, expires after 10 minutes, and allows at most five guesses. OTP requests are rate limited and can be resent once per minute per address.
- Configure `RESEND_API_KEY` and `EMAIL_FROM` in the backend deployment environment to enable OTP email. `EMAIL_FROM` must use a sender address verified in Resend. Leave both blank to disable the feature; OTP endpoints return `503` until Resend is configured. Keep the API key only in the backend environment, never in the app.
- `GET /api/auth/me` returns the authenticated user.

All data routes below require the user's bearer token and scope reads/writes to that account:

- `POST /api/payment-orders` accepts `{ "amount": 249.50 }`, creates a UPI payment order with a 10-minute matching window, and returns a UPI URI and QR image data URL. `GET /api/payment-orders` lists recent orders, and `GET /api/payment-orders/:id` returns an active order's QR. Paginated list requests use `limit` and `offset` and return `items` and `hasMore`; calls without those parameters retain the legacy array response. A shared direct-UPI QR cannot be remotely revoked; a payment made after the matching window will not auto-match.
- Configure the merchant UPI VPA/name in the authenticated app's **Settings → Merchant UPI details**; new settings override the `UPI_MERCHANT_VPA` and `UPI_MERCHANT_NAME` backend environment fallback. These values are never read from Expo `EXPO_PUBLIC_*` variables. Existing payment orders keep their original merchant details. An active amount can be used by only one order at a time across the configured merchant account; the API rejects duplicates rather than silently changing the amount.
- `GET /api/dashboard` and `GET /api/wallet` return per-account totals and recent activity.
- `GET /api/transactions` and `GET /api/transactions/:id` return saved payment alerts. Supplying `limit` and `offset` to the list endpoint returns `{ "items": [...], "hasMore": true }`; the app requests 10 items at a time. Calls without pagination parameters retain the legacy array response.
- `POST /api/transactions/sms-sync` accepts parsed metadata from a user-confirmed manual SMS sync. It stores only sender ID, amount, direction, timestamp, and optional reference; raw SMS text and OTPs are not persisted. Repeated source IDs are deduplicated.
- `POST /api/transactions/notification-sync` accepts parsed metadata only from the built-in supported Android payment-app allowlist and the account's `authorizedNotificationApps` selection. Other app packages are rejected, notification text is never stored, and alerts use the same unverified order-candidate matching as SMS.
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, and `POST /api/notifications/read-all` manage in-app alerts. Paginated list requests return `items`, `hasMore`, and the account-wide unread count in `meta`; calls without pagination parameters retain the legacy array response.
- `GET/PUT /api/monitor/settings` persists each user's SMS sender allowlist and selected Android notification app package allowlist. `GET/PUT /api/settings` persists in-app notification preferences.

SMS- and notification-derived transactions are always marked unverified. **Settings → Website payment approval** independently controls automatic and manual approval. Manual approval is enabled by default; automatic approval uses the legacy `WEBSITE_ORDER_AUTO_CONFIRM_MATCHES` environment value only until the account saves its own preference. Automatic approval can mark a matched website order `merchant_confirmed` from an incoming device alert, which can be spoofed or delayed; it is not bank/provider verification. Keep automatic approval off for real fulfillment. When manual approval is enabled, the authenticated merchant can confirm an active alert match after checking the bank/UPI account. If both options are off, orders remain candidates. The wallet endpoint intentionally returns `verifiedBalance: null`; device alerts cannot establish a real bank balance. These UPI QR codes initiate payment to the configured UPI ID; they are not a payment-gateway/acquirer integration and do not provide automatic settlement verification.

## Website REST checkout (direct UPI with merchant confirmation)

This checkout API is for a website you control. It creates a direct UPI QR against the merchant VPA saved in the account's app settings (falling back to the backend environment); it is **not** a payment gateway integration. A website API connection guide, including the existing Flipkart server routes, is in [`../WEBSITE_PAYMENT_API_GUIDE.md`](../WEBSITE_PAYMENT_API_GUIDE.md). Configure approval behavior in the Pay Gateway app. If no automatic-approval preference has been saved, the legacy `WEBSITE_ORDER_AUTO_CONFIRM_MATCHES` value is used as the default. Alert-based auto-approval is not payment verification and must not be used for real fulfillment.

Configure these backend-only environment variables on Render:

- `MERCHANT_API_KEY` and `MERCHANT_USER_ID` are optional legacy configuration. New integrations should generate a key from **Settings → Website integration** in the Pay Gateway app and copy it to the website server environment. The displayed user ID identifies the Gateway account the key is associated with. Only a hash is stored by the backend and the plaintext key is shown once.
- `CORS_ORIGINS`: comma-separated exact website origins, for example `https://shop.example.com,https://www.shop.example.com`, so browser status polling is allowed.
- `UPI_MERCHANT_VPA` and `UPI_MERCHANT_NAME`: fallback receiving UPI account settings. The authenticated app's saved merchant settings override these for new orders.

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

The authenticated app endpoint `GET /api/payment-orders?source=website` lists website orders, including the original total, unique adjustment, payable amount, website order ID, and match status. Paginated requests use `limit` and `offset` and return `items` and `hasMore`; the app requests 10 at a time and loads later pages on demand. Calls without pagination parameters retain the legacy array response. For an unexpired `sms_candidate`, `POST /api/payment-orders/{orderId}/confirm` manually confirms the order. The endpoint is authenticated, scoped to the current user, limited to website orders with a matched alert, and idempotent for already-confirmed orders. The app asks the merchant to attest that the amount was actually credited before it sends this request.

### Poll the candidate status

The browser can poll `GET /api/checkout/orders/{orderId}` every few seconds with the returned `x-checkout-token` header. The token is read-only and scoped to one order; keep it private to that checkout. Polling returns `pending`, `candidate`, `merchant_confirmed`, or `expired`. `candidate` means an SMS/selected-app alert matched the amount and time window; it is **not** payment confirmation. Manual mode returns `merchant_confirmed` after an authenticated merchant action; test-only auto mode returns it after an exact alert match with `confirmationMethod: "sms_alert_auto"`. In either case `paymentVerified` remains false because no bank/provider settlement was verified. Auto-match mode must not be used for real fulfillment. For independently verified settlement, integrate a payment provider/bank webhook and verify its signature.

```js
const response = await fetch(`${apiBase}${checkout.statusUrl}`, {
  headers: { 'x-checkout-token': checkout.checkoutToken },
});
const status = await response.json();
if (status.status === 'candidate') {
  // Show “payment alert detected — awaiting merchant verification.”
} else if (status.status === 'merchant_confirmed' && status.canFulfill) {
  // The merchant manually confirmed receipt; show the website success page.
}
```

The merchant API key is server-to-server only. Browser polling is read-only and uses the per-order checkout token. Keep `CORS_ORIGINS` limited to your website origins. Never trust a browser-supplied order amount: calculate the amount from the order in your own backend.

Passwords are stored as scrypt hashes; authentication tokens expire after seven days. User records contain a name and one email/mobile identifier only.

For the mobile app, set `EXPO_PUBLIC_API_URL` to the reachable API base URL (for example, `http://10.0.2.2:4000` for an Android emulator or your computer's LAN IP for a physical device). Never put the backend token secret in the app.
