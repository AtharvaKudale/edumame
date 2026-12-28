# EduMame: instructions for coding agents

Education management platform: ERP, admission CRM, LMS and online examinations. The official name is **EduMame**. The
specification calls it EduManage; never use that name in the product.

**Current phase: 1, web application.** Milestones 0 to 10 are built and await the owner's review. Read
[docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) before you start.

## Limits

- A push to `main` is a production release through Vercel. Work on a branch, and merge only with the owner's approval.
- Never run `supabase/seed.sql` on a hosted project.
- No Flutter or other mobile work until the owner starts Phase 2.
- The stack is frozen: Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Zod, Recharts and
  Supabase. No NestJS, MongoDB, Firebase database, React Native, Expo or other backend. Any change needs approval.
- Do not build what "Out of scope" in [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) lists.
- Ask before you deploy, create or change an external account or paid service, or destroy data.
- Do not change an approved business rule silently. Open questions and their defaults are in
  [docs/DECISIONS.md](docs/DECISIONS.md).

## Security

- Authorization belongs in the database. Interface checks are only for convenience.
- In a policy or function, write `(select app.fn(...))`, so that the check runs once per query.
- Never disable RLS. A migration that creates a table also adds RLS, policies, grants and allow and deny tests.
- Every tenant table has `institute_id`, and foreign keys include it.
- Money, admissions, exam attempts, results and roles change only through PostgreSQL functions.
- The service-role key never enters the web app. Verify users with `getClaims`, not `getSession`.
- Routes are private unless `src/lib/auth/routes.ts` lists them.
- Synthetic data only. Never show invented numbers in the interface.

## Conventions

- One folder per module in `src/features`; its README gives the file layout. Features do not import each other.
- Server Components by default. Add `"use client"` only where interaction needs it.
- Parse all outside input with Zod. Infer types from schemas.
- Lists page, filter and sort in the database, with the state in the URL.
- Use `AppShell`, `PageHeader`, `DataTable`, `EmptyState`, `ErrorState` and `ConfirmDialog` before writing new ones.
- Use theme colors such as `bg-primary`, never fixed ones, so that dark mode works.
- When a page is built, set its `href` in `src/config/navigation.ts`.
- Permissions live in `src/lib/permissions/catalogue.ts`. After a change, run `npm run docs:permissions`.
- Files in `src/components/ui` come from shadcn. Add one with
  `node node_modules/shadcn/dist/index.js add <component>`.
- Next.js 16 differs from older versions: `src/proxy.ts` replaces middleware, and `params` and `cookies()` are promises.
  Its documentation is in `node_modules/next/dist/docs`.

## Before you finish

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run db:test
```

Report only results you saw. Then update `PROJECT_STATUS.md`, `FEATURE_MATRIX.md`, `CHANGELOG.md`, `KNOWN_ISSUES.md` and
any design document the change affects. An interface without its database rules is not an implemented feature.
