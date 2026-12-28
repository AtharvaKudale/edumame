# Deployment

Nothing is deployed, and no GitHub, Supabase or Vercel project has been created. Creating them needs the owner's
approval.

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

## First setup, once approved

1. Create the private GitHub repository, push `main` and require the CI check on it.
2. Create the Supabase development project. In Auth, turn sign-up off and copy the password rules from
   `supabase/config.jsonc`.
3. Link the project and apply the migrations with `npx supabase db push`.
4. Import the repository in Vercel and add the settings above.

## Releases

- Migrations only move forward. Apply them before the web version that needs them, and keep them compatible with the
  version still running.
- To undo a web release, promote the previous Vercel deployment. To undo a schema change, write a new migration.
- Backups, restore rehearsal and monitoring are set up in Milestone 10, before real data is entered.
