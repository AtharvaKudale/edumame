# Features

Each business module gets one folder here when its milestone starts, for example `admissions/`.

| File or folder | Holds                                                     |
| -------------- | --------------------------------------------------------- |
| `schemas.ts`   | Zod schemas and the types inferred from them              |
| `queries.ts`   | Reads, server-only, through the RLS-bound Supabase client |
| `actions.ts`   | Server Actions: validate, check permission, call the RPC  |
| `components/`  | Interface parts used only by this feature                 |

A feature may import from `components`, `lib`, `config` and `types`. It must not import from another
feature. Move shared code to `lib` or `components/shared`.
