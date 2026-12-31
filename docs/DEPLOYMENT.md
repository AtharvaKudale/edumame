# Deployment

The website runs from the branch `main`: a push to it is a production release. Version 0.3.0 was released on 28 December
2026, and the hosted database has all eleven migrations. Other branches get previews.

## Environments

| Environment | Web            | Backend                              | Data             |
| ----------- | -------------- | ------------------------------------ | ---------------- |
| Local       | `npm run dev`  | Supabase CLI stack in Docker         | Synthetic seed   |
| Preview     | Vercel preview | Supabase development project         | Synthetic seed   |
| Production  | Vercel         | Separate Supabase production project | Real, restricted |

## Settings

| Variable                               | Where                  | Secret |
| -------------------------------------- | ---------------------- | ------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Every environment      | No     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Every environment      | No     |
| `NEXT_PUBLIC_SITE_URL`                 | Every environment      | No     |
| `ENABLE_LAYOUT_PREVIEW`                | Local and preview only | No     |

`NEXT_PUBLIC_` values are fixed at build time, so a change needs a new build.

## First setup

1. **Database.** Done on 28 December 2026. For later migrations: apply the migrations, never the seed. Take the connection string from the Supabase dashboard and keep it
   out of the repository:

   ```bash
   npx supabase db push --db-url "$SUPABASE_DB_URL"
   ```

2. **Auth settings** in the Supabase dashboard: turn off sign-up, set the minimum password length to 10 with letters and
   digits, set the Site URL to the address of the site, add the same address to the redirect list, and paste
   the two templates from `supabase/templates`. Add your own SMTP server, because the built-in one sends only a few emails
   an hour.
3. **Edge Function.** `npx supabase functions deploy invite-user --project-ref <ref>`. It sends the invitations.
4. **Vercel.** Add the settings above to one project. Three projects are connected to the repository and one is enough.
5. **First administrator.** Create the user under Authentication in the Supabase dashboard, then run in its SQL editor:

   ```sql
   select app.bootstrap_institute('Your institute', 'your-institute', 'admin@your-domain');
   ```

   Everyone else is invited from the Users page.

State on 28 December 2026: all steps are done, and email goes out through the owner's SMTP server. The hosted site
runs version 0.8.0 with all migrations up to `20261231100000_hosted_videos.sql`, released on 31 December 2026.

## Video server for live classes

The files are in `infra/video-server`. Without the three settings, the live class pages say that the server is not set up.

1. Rent a Linux server in or near India with a public address. Start with 4 processors, 8 GB of memory and a traffic
   allowance of several TB. One picture of about 1.5 Mbit/s for 40 students is about 27 GB for each hour.
2. Point a name such as `live.example.org` to it (an A record).
3. Open these ports: 80 and 443 TCP, 7881 TCP, 7882 UDP. Keep 7880 closed to the outside.
4. Install Docker, copy the folder to the server, copy `.env.example` to `.env` and fill it in.
5. Run `docker compose up -d`. `https://live.example.org` then answers `OK`.
6. In Vercel, set `LIVEKIT_URL` (`wss://live.example.org`), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`, and publish again.

For a first try, a free LiveKit Cloud project gives the same three values. In December 2026 it included 5,000 participant
minutes a month and 100 people at once: about two classes of one hour with 40 students.

A class of 200 needs more. In December 2026 the free plan refused the 101st person, and the Ship plan ($50 a month) took 1,000
people and included 150,000 participant minutes (12 classes of one hour with 200) and 250 GB. A screen and camera of 3 Mbit/s
for 200 students are up to 270 GB an hour, less when the picture stands still. An own server needs a network of about 1 Gbit/s
for that, and a trial with the real number of people before it is relied on.

Supabase allows 150 sign-ins and session renewals in 5 minutes for each address, 30 at one moment. The website signs people in
from the addresses of Vercel, which they share. For big classes, raise the limit for token refreshes in Supabase under
Authentication, Rate Limits.

## Video host for recordings and lesson videos

Without these settings, recordings download as a file and lessons take videos up to 50 MB.

1. Create a video library in Bunny Stream. Keep only the sizes 360p, 480p and 720p, and do not keep the original files.
2. Open the pull zone of the library and turn on token authentication.
3. In Vercel, set `BUNNY_LIBRARY_ID`, `BUNNY_API_KEY`, `BUNNY_CDN_HOST` (ends in `.b-cdn.net`) and `BUNNY_TOKEN_KEY` (from the
   security settings of the pull zone), and publish again.
4. Upload one short video into a lesson and play it as a student.

## Backup and recovery

- Supabase makes daily backups on paid plans only. On the free plan, run `supabase db dump` on a schedule and keep the
  file somewhere private. Storage files need their own copy.
- Rehearsed on the local stack on 28 December 2026: a dump of the `public`, `app` and `auth` schemas was restored into an
  empty database in 6 seconds. All rows, 135 policies, 131 functions and 412 constraints matched. Create the extensions
  `pgcrypto`, `btree_gist` and `uuid-ossp` in the `extensions` schema first. Messages about default privileges are
  harmless.
- Rehearse again on the hosted project before real data is entered. Scheduled jobs are recreated by the migrations.

## Releases

- Migrations only move forward. Apply them before the web version that needs them, and keep them compatible with the
  version still running.
- To undo a web release, promote the previous Vercel deployment. To undo a schema change, write a new migration.
- A push to `main` is a production release, because Vercel publishes that branch.
