# Changelog

## [1.0.2] - 2026-12-17
- Initial Capacitor wrapper around the existing OWEN POS HTML/CSS/JS application.
- Separated inline styles and scripts into `www/css/style.css` and `www/js/app.js` with `www/assets/` directory.
- Added `release.yml` GitHub Actions workflow and `package-lock.json`.
- Replaced the app's IndexedDB persistence with SQLite while preserving existing POS features.
- Added one-time migration of existing IndexedDB and localStorage data into SQLite.
- Kept checkout, stock, and receipt numbering updates atomic; failed checkouts leave app state unchanged.
