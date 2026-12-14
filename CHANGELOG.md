# Changelog

## [1.0.0] - Unreleased
- Initial Capacitor wrapper around the existing OWEN POS HTML/CSS/JS application.
- Separated inline styles and scripts into `www/css/style.css` and `www/js/app.js` with `www/assets/` directory.
- Added `release.yml` GitHub Actions workflow and `package-lock.json`.
- Existing IndexedDB database and business logic are retained for the first migration stage.
