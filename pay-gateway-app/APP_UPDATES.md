# Android app updates

The app checks `GET /api/app-update` at launch and when it returns to the foreground. The backend serves the active release from the protected APK manager first, falling back to the latest stable GitHub Release when no manual release is active. The backend caches release metadata for five minutes. A newer stable `vX.Y.Z` release displays an optional prompt; choosing **Later** dismisses it for the current foreground session, and the app checks again the next time it opens or returns to the foreground.

The updater selects `app-release.apk` for ARM64 phones or `app-armeabi-v7a-release.apk` for ARMv7 phones. Attach both APKs to every stable GitHub Release. Draft and prerelease versions are ignored.

For manual releases, make sure each update URL serves the APK for that same release. Android checks the APK's actual package and version code, not the backend's version label; a stale APK with a lower version code is rejected as a downgrade. The manager's single-file upload is used for both architectures, so upload a universal APK there, or provide separate ARM64 and ARMv7 URLs.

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

For the protected APK manager's single-file upload, build a universal APK containing both supported phone architectures:

```sh
cd pay-gateway-app/android
./gradlew --no-daemon assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

Upload the resulting `app/build/outputs/apk/release/app-release.apk` as the universal APK. For separate public URLs, use the two ABI-specific APKs instead.

Use the same Android signing key for every release; Android will reject an update signed with a different key. The current APKs use the existing local Android debug key, so keep that key safe and build future updates with it.

Before activating a manual release, download each configured URL and verify the APK's package name, version name, and version code match the release form. An active manual release takes precedence over GitHub assets.

The updater is first included in v1.0.5. Older installed versions do not contain the updater and must install v1.0.5 manually once. Android also requires the user to allow installs from Pay Gateway when prompted and confirm each installation.
