# TURFLY — Find Your Turf. Book Your Game.

Turf/sports-ground booking web app. Customers browse and book hourly slots, owners list turfs, admins approve listings.

**Stack:** HTML · CSS · vanilla JS · Supabase (Auth, Postgres, Storage, RLS) · Payment: Pay at Venue

## Features
- Customer: search/filter turfs, live slot availability, booking with QR ticket, cancel (2-hour rule)
- Owner: dashboard, add/edit turfs with image upload, view bookings
- Admin: approve listings, manage users and bookings
- Double-booking prevented in the database (constraints + booking functions), access controlled by RLS

> **Quick start:** see [SETUP_WITH_AI.md](SETUP_WITH_AI.md) to get this running with any AI assistant.

## Setup
1. Create a project at [supabase.com](https://supabase.com).
2. Authentication → Providers → Email: turn **off** "Confirm email" (easier for demos).
3. SQL Editor: run `supabase/setup.sql`.
4. Project Settings → API: put the Project URL and **anon** key in `config.js` (never the service-role key).
5. Open the folder with VS Code Live Server (`index.html`), or any static server.
6. First admin: register normally, then run the `update profiles set role='admin' ...` line at the bottom of `setup.sql`.

> The anon key is public by design; security comes from RLS policies in `setup.sql`.

## Demo flow
Owner registers → adds turf → admin approves → customer books a slot → slot shows "Booked" → customer cancels → slot is free again.

## Structure
```
index / login / turfs / turf-details / booking / my-bookings / ticket   customer pages
owner.html   owner dashboard        admin.html   admin panel
app.js       all app logic          style.css    responsive styles
config.js    Supabase URL + anon key
qrcode.js    QR generator (MIT, Kazuhiko Arase)
supabase/setup.sql   tables, constraints, functions, RLS, storage
```

## Deploy
GitHub Pages: Settings → Pages → deploy from `main` / root.

## License
MIT — see [LICENSE](LICENSE). `qrcode.js` is © Kazuhiko Arase, MIT.
