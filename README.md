# BYC Rowing Beacon

Zero-login web app for safer coastal rowing at Barry Yacht Club: rowers scan a QR code, log the outing in three taps, and their phone sends a GPS heartbeat to a live shore cover map.

- `/` — launch screen with live wind advisory, then a black, low-power beacon screen
- `/shore` — live map, overdue alerts, breadcrumb trails, shore sign-off
- `/qr` — printable boathouse poster

Next.js · Tailwind · Supabase (optional; runs in demo mode without it) · Leaflet + OpenStreetMap · Open-Meteo.

**Prototype.** Boat and member names are placeholders. See [SETUP.md](SETUP.md) to connect a shared database and deploy for free.
