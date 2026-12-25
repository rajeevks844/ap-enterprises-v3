# A.P. Enterprises — Android & iOS Mobile App Guide

You have **two** ways to ship A.P. Enterprises on **Android & iOS**:

## Option 1: Instant Free App (PWA — Already Live!)
Works right now with zero App Store / Play Store fees:
- **iPhone / iPad (Safari):** Open your site → tap **Share** → **Add to Home Screen**.
- **Android (Chrome):** Open your site → tap the **Install App** banner (or menu `⋮` → **Install app**).
- Note: Chrome requires **HTTPS** (after connecting your Hostinger domain + Certbot SSL) to trigger the native Play-style install popup and Service Worker offline caching.

## Option 2: Native Play Store (`.apk`/`.aab`) & App Store (`.ipa`) via Capacitor 6

Before publishing to stores, update `server.url` in `capacitor.config.json` to your **HTTPS domain** (and remove `"cleartext": true`).

### Build Android APK / AAB (Windows / Mac / Linux)
Requires **Node.js 20+** and **Android Studio**:
```bash
cd mobile
npm install
npx cap add android
npx cap sync android
npx cap open android
```
In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (for direct install) or **Generate Signed Bundle** (for Google Play Store — `$25` one-time developer account).

### Build iOS App (`.ipa`)
Apple requires **macOS + Xcode** (or a free-tier cloud CI like **Codemagic** / GitHub Actions `macos-latest`):
```bash
cd mobile
npm install
npx cap add ios
npx cap sync ios
npx cap open ios
```
In Xcode: select your Signing Team → **Product → Archive** → distribute to **TestFlight / App Store** (`$99/yr` Apple Developer account).
