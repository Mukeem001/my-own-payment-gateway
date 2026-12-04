# Android app updates

The app checks the public GitHub Releases page through `GET /api/app-update` at launch and when it returns to the foreground. The backend caches release metadata for five minutes. A newer stable `vX.Y.Z` release displays an optional prompt; choosing **Later** dismisses it for the current foreground session, and the app checks again the next time it opens or returns to the foreground.

The updater selects `app-release.apk` for ARM64 phones or `app-armeabi-v7a-release.apk` for ARMv7 phones. Attach both APKs to every stable GitHub Release. Draft and prerelease versions are ignored.

## Publishing a release

1. Update `expo.version` and increment `expo.android.versionCode` in `app.json`. Keep the app and package versions aligned.
2. Set the same `versionName` and `versionCode` in `android/app/build.gradle`; the local `android/` directory is ignored by Git.
3. From `pay-gateway-app/android/`, build both APKs:

   ```sh
   ./gradlew --no-daemon assembleRelease -PreactNativeArchitectures=arm64-v8a
   cp app/build/outputs/apk/release/app-release.apk /tmp/pay-gateway-arm64.apk
   ./gradlew --no-daemon assembleRelease -PreactNativeArchitectures=armeabi-v7a
   cp app/build/outputs/apk/release/app-release.apk app/build/outputs/apk/release/app-armeabi-v7a-release.apk
   cp /tmp/pay-gateway-arm64.apk app/build/outputs/apk/release/app-release.apk
   ```

4. From the repository root, publish the exact asset names with the matching stable tag:

   ```sh
   gh release create vX.Y.Z \
     --title "Pay Gateway vX.Y.Z" \
     --notes "Describe the update here." \
     pay-gateway-app/android/app/build/outputs/apk/release/app-release.apk \
     pay-gateway-app/android/app/build/outputs/apk/release/app-armeabi-v7a-release.apk
   ```

Use the same Android signing key for every release; Android will reject an update signed with a different key. The current APKs use the existing local Android debug key, so keep that key safe and build future updates with it.

The updater is first included in v1.0.5. Older installed versions do not contain the updater and must install v1.0.5 manually once. Android also requires the user to allow installs from Pay Gateway when prompted and confirm each installation.
