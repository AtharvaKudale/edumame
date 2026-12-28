# Architecture

Follows Architecture Freeze v1.0: Next.js on Vercel for the web, Supabase for everything behind it, and Flutter later on
the same backend.

```mermaid
flowchart LR
  browser["Browser"] --> next["Next.js on Vercel"]
  browser -->|"live queries, realtime"| api["Supabase API"]
  mobile["Flutter app for Android"] --> api
  next -->|"acts as the signed-in user"| api
  api --> rls["RLS policies and functions"]
  rls --> db[("PostgreSQL")]
  api --> storage["Private storage"]
  cron["Supabase Cron"] --> db
  edge["Edge Functions"] --> db
```

## Principles

1. **The database is the authority.** RLS and PostgreSQL functions hold every rule that protects data. The web app and
   the mobile app are clients of the same rules.
2. **The web server has no special power.** It sends the user's own token to Supabase. The service-role key is not part
   of the web app.
3. **Reads go direct, sensitive writes go through functions.** Lists read tables under RLS. Admissions, money, attempts
   and publication call one function each.
4. **Tenant first.** Every tenant record carries its institute, in policies and in foreign keys.

## A request

1. `src/proxy.ts` sets the Content Security Policy, refreshes the session and sends signed-out visitors to `/login`.
   Routes are private unless `src/lib/auth/routes.ts` lists them.
2. The page or Server Action loads the user's membership and roles and checks the permission it needs (from Milestone 2).
3. Input is parsed with a Zod schema.
4. The query or function runs as the user, and PostgreSQL makes the final decision.
5. The user sees a result or a safe message. Details go to the server log.

## Data in the interface

| Need                                                       | Use                                              |
| ---------------------------------------------------------- | ------------------------------------------------ |
| First load of a page or list                               | Server Component                                 |
| Search, filters and pages                                  | URL parameters, so a view can be shared          |
| Data that changes while open (exam, notifications, picker) | TanStack Query, with Realtime to invalidate it   |
| Changes                                                    | Server Action, then revalidate the affected path |

Realtime sends only a signal to fetch again. The new data comes through the normal RLS-protected read.

## Code layout

| Folder                | Holds                                                       | May import from         |
| --------------------- | ----------------------------------------------------------- | ----------------------- |
| `src/app`             | Routes, layouts, loading and error pages                    | everything below        |
| `src/features/<name>` | Schemas, queries, actions and components of one module      | components, lib, config |
| `src/components`      | `ui` (shadcn), `layout` (portal frame), `shared` (patterns) | lib, config             |
| `src/lib`             | Supabase clients, auth, permissions, validation, security   | config, types           |
| `src/config`          | Roles, navigation, site details                             | lib/permissions         |
| `supabase`            | Config, migrations, functions, database tests, seed         |                         |

All six portals share one frame, `AppShell`. The user's roles choose the menu, so a page exists once even when several
roles use it.

## Institutes and sign-in

Phase 1 has one institute. A user's memberships decide the institute, so no page or address contains a hard-coded one.
When a second institute exists, a person who belongs to both gets a chooser.

## Mobile app

The Flutter app in `mobile` talks to Supabase directly, with the publishable key and the token of the signed-in user. It uses
the same Auth users, tables, functions and storage as the website. For that reason no business rule may exist only in a
Server Action. Android comes first, and iOS can come from the same code.
