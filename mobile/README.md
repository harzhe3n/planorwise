# Planorwise Mobile (iOS via xtool & Android via Capacitor)

Planorwise includes a full mobile bridge (`src/shared/mobile-bridge.js`) and responsive mobile bottom-bar layout so the exact same app runs smoothly on **iPhone (iOS)** and **Android**.

## 1. Sync latest web app files into mobile targets
From the root of the Planorwise repo:
```bash
npm run sync:mobile
```

## 2. Build & Install on iPhone using `xtool` (No Xcode needed!)
Make sure `xtool` is installed and your iPhone is plugged in (or connected via Wi-Fi):
```bash
cd mobile/ios-xtool
xtool dev
```
Or build an `.ipa` package:
```bash
cd mobile/ios-xtool
xtool build
```

## 3. Build for Android (APK / Google Play AAB)
```bash
cd mobile/capacitor
npm install
npm run sync
npm run android:add
npm run android:open
```
In Android Studio, click **Build → Generate Signed Bundle / APK** to publish on Google Play or install the APK directly on Android phones.
