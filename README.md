# OWEN POS — Capacitor Android

This project wraps the existing OWEN POS HTML/CSS/JavaScript app with Capacitor.
The web application is organized cleanly under `www/` (`index.html`, `css/style.css`, `js/app.js`, and `assets/`) without changing its business logic.

## Project structure

```text
POSO-Projectapk/
├── android/                  # Proyek Android Capacitor
├── www/                      # Aplikasi HTML/CSS/JS
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── app.js
│   └── assets/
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
- Initial version: `1.0.0` (versionCode will be configured in the Android project)

Do not change the Application ID after publishing the first APK. Android uses it to identify app updates.

## Requirements

- Node.js 24 or newer and npm 12 (Capacitor 9 requirements)
- Android Studio 2026.1.4 or newer
- Android SDK installed through Android Studio SDK Manager
- Android device with USB debugging enabled, or an Android emulator

## First setup

```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio, wait for Gradle sync, select a device, then press Run.

## After editing the web app

Edit files under `www/`, then run:

```bash
npx cap sync android
```

Then rebuild/run from Android Studio.

## Data safety warning

The current app uses IndexedDB database `kasir` (version 2). This first wrapper deliberately keeps that storage implementation unchanged. Do not clear app data, uninstall the app, or change the WebView storage origin while testing with real transactions. Make a backup from the app's **Lainnya → Backup data** screen before installing test builds.

The current source also has known persistence/transaction integrity issues from the static audit. Treat this as a development build, not a production-ready cashier system, until those issues are fixed and tested.

## GitHub publication

Create a public repository named `owen-pos`, then push this project. Do not commit signing keys, passwords, API tokens, or local Android SDK paths.

## Update system status

The in-app GitHub release checker and Android installer handoff are not included yet. They will be added after the first APK is confirmed to install and preserve local data. This avoids shipping an updater before the Android package identity and signing key are finalized.
