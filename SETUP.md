# Setup — Barry Yacht Club Rowing Beacon

Everything here runs on free tiers. No app store, no accounts for rowers.

| Page | Address | Who uses it |
|---|---|---|
| Launch & beacon | `/` | Rowers, from the QR code |
| Shore cover | `/shore` | Shore cover / duty officer |
| QR poster | `/qr` | Print once for the boathouse wall |

## 1. Try it with no setup (demo mode)

Without Supabase keys the app runs in **demo mode**: everything is saved in the browser on that one device.

- Open `/` on a phone, pick a boat and launch. Add `?sim` to the address (e.g. `/?sim`) to fake GPS movement on a laptop.
- Open `/shore` and tap **Add 3 demo boats** to see the on-water, overdue and no-signal states.
- A rower on one phone and shore cover on another will **not** see each other until step 2 is done.

Run locally: `npm install`, then `npm run dev`, then open http://localhost:3000.

## 2. Shared database (Supabase, free)

1. Create a project at https://supabase.com (choose the London region).
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` → **Run**. (Run it again after updating the app: it only adds what is missing.)
3. **Project Settings → API Keys** (older dashboards: **Settings → API**): copy the **Project URL** and the **anon / publishable** key. The anon key is designed to be public; never use the `service_role` / secret key in this app.

## 3. Deploy to Vercel (free), so phones share data

1. https://vercel.com → sign in with GitHub → **Add New → Project** → import `byc-rowing-beacon`.
2. Before deploying, add two **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your anon / publishable key
3. **Deploy**. Your link is `https://<project>.vercel.app`. Open `/qr` on it and print the poster.

Every push to `main` redeploys automatically.

### GitHub Pages instead (what the demo link uses)

`STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/byc-rowing-beacon npm run build` writes a static site to `out/`. Publish it to the `gh-pages` branch with an empty `.nojekyll` file. Add the two Supabase variables to the same command to make the Pages build shared rather than demo mode.

## 4. Editing boats, names, checklists and limits

All in `src/config/clubData.ts`: boats, cox names, crew and duration pills, the **pre-launch checklist** (`LAUNCH_CHECKS`, plus `BOAT_EXTRA_CHECKS` for boats such as the RIB), the **end-of-session checklist** (`ASHORE_CHECKS`), the **problem options** (`PROBLEM_OPTIONS`), wind thresholds (15 / 20 kt gusts), ping interval (60 s), the 3-hour cutoff and the emergency text. The checklist wording supplied is a placeholder: replace it with the club's own procedure. Edit on github.com (pencil icon), commit, and Vercel redeploys in about a minute.

## 5. How the safety logic works

- **Heartbeat:** one position every 60 s while the screen stays on. Pings that fail to send are queued on the phone and sent in order when signal returns; the rower sees *Offline — Buffering N Pings*.
- **Overdue:** a boat turns pulsing red on `/shore` once it passes launch time + planned duration.
- **No signal:** amber after 5 minutes without a ping.
- **3-hour cutoff:** GPS and the wake lock stop automatically. The boat is marked `auto_ended` and stays on the shore screen as **TRACKING STOPPED — NOT CONFIRMED ASHORE** until the crew or shore cover signs it off, so an overdue crew never drops silently off the dashboard.
- **Pre-launch checklist:** after LAUNCH BOAT, every item must be ticked before tracking starts. The ticked list is saved with the outing and shown on the shore card.
- **End-of-session checklist:** shown after BACK ASHORE, with a tap-to-report list of damage, problems or near misses. The boat is already signed off before this, so a crew that skips the checklist never leaves a boat showing "on the water". Reports appear on `/shore` under *Problems reported today*.
- **BACK ASHORE** asks "Is everyone ashore?" first, so a wet sleeve or pouch can't end tracking by accident.
- **Mark Safely Ashore** on `/shore` needs a second tap within 5 s. If shore signs a boat off, the rower's phone stops tracking at its next heartbeat.

## 6. Before real use (read this)

- **Phones:** GPS only runs while the browser is open with the screen on. iPhones stop location as soon as Safari is backgrounded or the screen locks; the wake lock helps (iOS 16.4+, Android Chrome) but test your own phones in the pouch on the water.
- **This is an aid to shore cover,** not a replacement for VHF, a safety brief or the signing-out procedure.
- **Open access:** with zero logins, anyone who has the web address and key can read live positions and sign boats off. Fine for a pilot; for real use consider a shared shore PIN or Supabase Auth on `/shore`.
- **Personal data (UK GDPR):** members' location history is personal data. Tell members what is collected and why, and switch on the 30-day deletion at the bottom of `schema.sql`.
- **Free-tier limits:** free Supabase projects are paused after about a week with no activity (check https://supabase.com/pricing); restore from the dashboard, or open the app weekly. Open-Meteo is free for non-commercial use, and the wind figure is model data, not a measurement. OpenStreetMap tiles are fine for club-level use under their tile policy.
