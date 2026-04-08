# Fire Retail Desk

Cross-platform offline desktop software for store owners who sell physical goods and need:

- billing and invoices
- product and inventory management
- expense tracking
- analytics dashboard
- local backup and restore

## Stack

- Tauri 2
- React 19
- TypeScript
- Vite
- SQLite via Tauri SQL plugin

## Current foundation

This repository now includes:

- cross-platform desktop app scaffold
- MVP screen shell aligned to the retail product spec
- local-first frontend structure
- initial SQLite migration schema
- sample analytics-driven dashboard content

## Planned implementation order

1. database migrations and seed data
2. setup wizard and settings
3. products and inventory flows
4. billing and invoice transactions
5. expenses and reports
6. backup and restore

## Run

Install dependencies:

`npm install`

Run the frontend in the browser:

`npm run dev`

Run the desktop app:

`npm run tauri:dev`

## Notes

- The app is designed to work fully offline.
- Business data should live in a local SQLite file.
- Invoice, stock, and purchase changes must use database transactions.
