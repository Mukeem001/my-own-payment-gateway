# Pay Gateway

A payment-monitoring app built with Expo SDK 58, React Native, TypeScript, and Expo Router.

## Run locally

```bash
npm install
npx expo start
```

The UI can be previewed in Expo Go. SMS access requires the custom Android APK; Expo Go does not include this local native module. Validate code with:

```bash
npx tsc --noEmit
npm run lint
```

## Live data and backend configuration

Sign-in, dashboard, transactions, wallet activity, notifications, sender settings, and preferences use the authenticated backend API. Native apps store the access token with Expo SecureStore; web uses AsyncStorage because SecureStore is not available on web.

The app defaults to the production API. To use a development backend, set `EXPO_PUBLIC_API_URL` in `.env.local` and restart Expo. For an Android emulator, use `http://10.0.2.2:4000`; for a physical device, use your computer's LAN IP and make sure both devices share a network. Do not put credentials or production secrets in `EXPO_PUBLIC_*` variables; values with this prefix are bundled into the client. The profile screen can sign out and the app restores valid sessions on startup.

SMS sync is Android-only and manual. Add exact bank/payment sender IDs, then tap **Sync payment SMS** and confirm the disclosure before Android asks for `READ_SMS`. The native reader queries only those sender IDs, extracts amount/direction/date/optional reference locally, rejects OTP-like messages, and discards message text. After confirmation, only this parsed metadata is uploaded to the authenticated account and shown by the dashboard, transaction, wallet-activity, and notification screens. SMS alerts remain unverified and never count as wallet funds; SMS is not read in the background.

Payment-app notification monitoring is also Android-only and requires the user to enable **Notification access** in Android Settings. Android grants the listener visibility into notifications across apps. Pay Gateway lists only installed apps from its supported-payment-app list and processes notifications only for apps the user selects. Parsed amount, direction, timestamp, app name, and optional reference are uploaded automatically to the authenticated backend; raw notification text and unrelated app notification content are never stored or uploaded. The bearer token used by the listener is encrypted with Android Keystore. If the backend is unreachable, parsed metadata stays in the app's local queue until a later sync. Disable access in Android Settings or unselect an app to stop monitoring it. Notification-derived alerts and matches remain unverified.

This version does not connect to a bank or payment-gateway provider API. A verified bank balance and independently confirmed payments are unavailable until such a provider integration is configured; the wallet deliberately displays no verified balance.

The **Create QR** action creates an order in the authenticated backend and displays a UPI QR for the merchant UPI ID configured in the backend `.env`. Its alert-matching window is 10 minutes; a direct-UPI QR cannot be remotely revoked, and payments after that window will not auto-match. Active orders must have distinct exact amounts. SMS sync or selected-app notification monitoring can label an order as an unverified candidate when a credit amount matches; neither confirms payment nor changes the wallet balance. Verify funds in the bank/UPI account before fulfilling an order.

Transaction, website-order, QR-order, and notification lists initially load 10 records. Use **Load more** to fetch additional records only when needed.

`READ_SMS` is hard-restricted by Android: the installer must allowlist it before the user can grant it. Installing a downloaded APK through a browser or file manager may leave SMS permission ungrantable; **Allow restricted settings** is a separate control and does not unlock SMS. For local device testing, enable USB debugging, connect the phone, then install from this folder with Android Debug Bridge:

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Do not pass `--restrict-permissions`. After installation, open the app and grant SMS access when prompted. For Google Play distribution, this app's SMS use case requires a Play policy declaration and approval; approval is not guaranteed. See [Google Play's SMS permission policy](https://support.google.com/googleplay/android-developer/answer/10208820).

## Build an Android APK with EAS

1. Sign in to an Expo account and configure the project:

   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest build:configure
   ```

2. Start an installable APK build using the included `preview` profile:

   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```

3. Follow the build link printed by EAS to download the APK after the cloud build finishes. EAS can create an Android signing key if one is not configured.

For Google Play distribution, use the `production` profile, which builds an Android App Bundle (`.aab`):

```bash
npx eas-cli@latest build --platform android --profile production
```

## Main app structure

- `src/app/(tabs)/`: Home, transactions, monitor, wallet, and profile tabs
- `src/app/payment-orders.tsx`: Create UPI QR orders and review possible SMS amount matches
- `src/app/transactions/[id].tsx`: Transaction details
- `src/app/login.tsx`, `register.tsx`, `onboarding.tsx`, `splash.tsx`: Entry and auth flows
- `src/app/notifications.tsx`, `settings.tsx`: Supporting screens
- `src/components/fintech-ui.tsx`: Shared fintech components
- `src/constants/`, `src/mock-data/`, `src/services/`, `src/types/`: Design, sample records, API client, and domain types
