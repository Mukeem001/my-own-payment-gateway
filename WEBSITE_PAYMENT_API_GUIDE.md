# Website payment API connection guide

This project already connects the Flipkart website to Pay Gateway using a
server-to-server checkout. Keep the merchant API key and checkout token on the
website server; the browser must never call the merchant-create endpoint with
the API key.

## 1. Configure the Gateway

In the Pay Gateway app, open **Settings → Website integration** and generate a
merchant API key. Copy the new key to the website server environment. The
displayed merchant user ID identifies the Gateway account associated with that
key. The backend stores only a hash of the key; it is shown once in the app, so
keep the copied value safe.

The backend's `MERCHANT_API_KEY` and `MERCHANT_USER_ID` environment variables
remain supported for existing integrations, but are not required when using a
key generated in the app. Configure these UPI fallback values in the Pay
Gateway backend environment (for example, Render):

```dotenv
UPI_MERCHANT_VPA=<merchant VPA>
UPI_MERCHANT_NAME=<merchant display name>
```

Never put the merchant API key in website frontend environment variables such
as `VITE_*` or `EXPO_PUBLIC_*`.

The merchant VPA/name can also be edited in the Pay Gateway app under
**Settings → Merchant UPI details**. Saved app settings belong to that Gateway
account and override the environment fallback for newly created QRs. Existing
orders keep the merchant VPA/name snapshot they were created with.

## 2. Configure the website server

On the Flipkart server (not the client), set:

```dotenv
PAY_GATEWAY_URL=https://my-own-payment-gateway.onrender.com
PAY_GATEWAY_API_KEY=<key copied from Pay Gateway app Settings>
```

The two API key values must match. Keep them in the hosting provider's server
environment settings and out of source control. The website server should use
HTTPS when calling the hosted Gateway.

## 3. Existing Flipkart checkout flow

The customer first creates a store order. The website then calls its own
authenticated server endpoint:

```text
POST /order/:storeOrderId/website-checkout
GET  /order/:storeOrderId/website-checkout
```

The website server calculates the total from its stored order and current
product prices, then calls the Gateway:

```http
POST /api/merchant/orders
Host: my-own-payment-gateway.onrender.com
x-api-key: <PAY_GATEWAY_API_KEY>
Content-Type: application/json
```

```json
{
  "amount": 249.50,
  "merchantOrderId": "<store-order-id>:1"
}
```

`merchantOrderId` must uniquely identify the checkout attempt. Retrying the
same ID and amount returns the same checkout; reusing the ID with a different
amount returns `409`. The Gateway deducts a disclosed ₹0.01–₹0.99 unique amount
adjustment from the entered base amount so concurrent orders with the same base
total can be distinguished (for example, ₹10.00 may become ₹9.23). The final
amount will not be below ₹1. Show the returned final `amount` to the customer,
not only `baseAmount`.

The create response includes the QR image (`qrCodeDataUrl`), UPI deep link
(`upiUri`), final amount, expiry, order ID, and a per-order `checkoutToken`.
The website server stores the token privately and returns only the checkout
details needed by its own client.

The Flipkart client displays the QR on desktop and offers the UPI link on
mobile. It polls its own `GET /order/:storeOrderId/website-checkout` endpoint
every five seconds. The website server uses the saved `checkoutToken` to call:

```http
GET /api/checkout/orders/<gateway-order-id>
x-checkout-token: <stored checkout token>
```

This keeps both Gateway credentials out of browser requests. The store server
marks the order paid and the client shows the success/redirect flow only after
the Gateway reports `merchant_confirmed`.

## 4. Set approval behavior in the app

In Pay Gateway **Settings → Website payment approval**:

- **Automatic approval On**: an exact-amount incoming SMS/selected-app alert can
  auto-approve a matching website order.
- **Manual approval On**: an authenticated merchant can confirm an alert-matched
  order after checking the actual bank/UPI account.
- If both are Off, a matching order remains a candidate and cannot be approved.
- When both are On, automatic approval takes precedence for alerts that match.

Automatic approval is based on device alerts, which can be spoofed or delayed.
It is **not** bank/provider settlement verification; keep it off for real
fulfillment. Manual approval is an operator attestation. The Gateway keeps
`paymentVerified: false` because it has no bank/provider settlement webhook.
For independent verification, integrate a payment provider and validate its
signed webhook before fulfilling orders.

An unapproved `candidate` status means only that an alert matched the order
amount and time window. The merchant must enable manual approval and confirm
the payment in the app after verification; the website will then observe
`merchant_confirmed` on its next status poll.

## 5. Statuses and error handling

The Gateway status endpoint returns one of:

- `pending`: waiting for an alert; show the QR and expiry.
- `candidate`: an alert matched; do not treat it as paid.
- `merchant_confirmed`: the configured approval path accepted the order.
- `expired`: the 30-minute matching window ended; start a new attempt if needed.

Handle non-2xx responses explicitly. Common responses include `400` for an
invalid amount/order ID, `401` for a missing or invalid merchant key, `409` for
an ID/amount conflict or unavailable unique amount, and `503` when the Gateway
merchant account or UPI details are not configured. Do not retry with a new
merchant order ID after a timeout until checking whether the previous request
created the order.

## 6. Local test checklist

1. Start the Gateway backend and website server with their respective
   environment variables configured.
2. Confirm Gateway health at `GET /api/health`.
3. In the Pay Gateway app, save the VPA/name and set **Automatic approval Off**
   and **Manual approval On**.
4. Place a test store order and confirm the checkout QR displays the returned
   final amount.
5. Sync a matching incoming alert. Confirm the website stays pending while the
   Pay Gateway app shows an unverified candidate.
6. Verify the credit in the bank/UPI app, then tap **Confirm payment received**
   in Pay Gateway. The website should see `merchant_confirmed` and show its
   success page.

Use test payments and do not rely on notification/SMS matching as payment proof.
