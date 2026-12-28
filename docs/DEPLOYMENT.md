# Deployment

The code is on the branch `build/phase-1`, and Vercel builds a preview of it. The ten migrations were
applied to the hosted database on 28 December 2026. Nothing has been released to production.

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

State on 28 December 2026: steps 1, 3, 4 and 5 are done, and so are the sign-up, password and address settings of step 2. Still open is the SMTP server. On the free plan Supabase refuses changes to the email templates without one, and its
default templates do not fit the `/auth/confirm` page. Invitation and recovery emails therefore do not work until an SMTP
server is set and both templates are applied.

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
