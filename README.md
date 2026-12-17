# OWEN POS — Capacitor Android

This project wraps the existing OWEN POS HTML/CSS/JavaScript app with Capacitor. The app uses SQLite for local persistence without changing its cashier features.

## Project structure

```text
POSO-Projectapk/
├── android/                  # Proyek Android Capacitor
├── www/                      # Aplikasi HTML/CSS/JS and built SQLite runtime
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── app.js
│   └── assets/
├── src/sqlite.js             # SQLite initialization
├── scripts/build.mjs         # Bundles SQLite web runtime and copies WebAssembly
├── capacitor.config.ts
├── package.json
├── package-lock.json
├── .gitignore
├── README.md
├── CHANGELOG.md
└── .github/
    └── workflows/
        └── release.yml
```

## Fixed Android identity

- App name: `OWEN POS`
- Application ID: `id.web.owenaja.pos`
- Current version: `1.0.2` (Android version code is generated from the package version)

Do not change the Application ID after publishing the first APK. Android uses it to identify app updates.

## Requirements

- Node.js 24 or newer and npm 12 (Capacitor 9 requirements)
- Android Studio 2026.1.4 or newer
- Android SDK installed through Android Studio SDK Manager
- Android device with USB debugging enabled, or an Android emulator

## First setup

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio, wait for Gradle sync, select a device, then press Run.

## After editing the web app

Edit files under `www/`, then run:

```bash
npm run build
npx cap sync android
```

Then rebuild/run from Android Studio.

## Data safety warning

The Android app stores products, sales, shop settings, and shifts in a local SQLite database. On first launch, existing IndexedDB data is imported into SQLite and left in place until you verify the migration. The browser build uses the same SQLite API, backed by the browser's storage layer. Do not clear app data, uninstall the app, or change the WebView storage origin while testing with real transactions. Make a backup from the app's **Pengaturan → Backup data** screen before installing test builds.

Build the web assets before syncing Capacitor so the SQLite runtime and its WebAssembly file are included in the app.

## About & Support

The About screen reads its version and third-party package license details from project metadata during `npm run build`. The repository does not currently declare an application license or publish a privacy policy, so the screen reports the missing license and does not show a policy link.

To enable the optional developer-support QRIS section, place the real QRIS image at `www/assets/support-qris.png`, `.jpg`, `.jpeg`, or `.webp`, then rebuild and sync. The build only configures the image when its file signature is valid; otherwise the support section is omitted. If the configured image cannot load, the section is hidden. No QR/payment code is generated or verified by the app.

## GitHub publication

Create a public repository named `owen-pos`, then push this project. Do not commit signing keys, passwords, API tokens, or local Android SDK paths.

## Update system status

The in-app GitHub release checker and Android installer handoff are not included yet. They will be added after the first APK is confirmed to install and preserve local data. This avoids shipping an updater before the Android package identity and signing key are finalized.
