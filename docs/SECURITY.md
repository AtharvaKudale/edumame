# Security

## In place now

| Control                                                      | Where                                    | Tested                   |
| ------------------------------------------------------------ | ---------------------------------------- | ------------------------ |
| Routes are private unless listed as public                   | `src/proxy.ts`, `src/lib/auth/routes.ts` | Unit and end-to-end      |
| Without Supabase settings, nobody is let in                  | `src/lib/supabase/proxy.ts`              | End-to-end               |
| Content Security Policy with a fresh nonce                   | `src/lib/security/csp.ts`                | Unit and end-to-end      |
| Framing, MIME sniffing and referrer headers                  | `next.config.ts`                         | Not tested automatically |
| Safe redirect helper, for the sign-in form                   | `src/lib/auth/routes.ts`                 | Unit                     |
| Environment errors name variables, not values                | `src/lib/env.ts`                         | Unit                     |
| Sign-up off; passwords of 10 or more with letters and digits | `supabase/config.jsonc`                  | Local config only        |
| New tables are not exposed automatically                     | `supabase/config.jsonc`                  | Local config only        |

The CSP allows inline styles, because Radix, Recharts and the sidebar set style attributes. Inline scripts stay blocked
without the nonce.

## Rules

1. Never turn off RLS, and never widen a policy just to make a query work.
2. A migration that creates a table also enables RLS and adds its policies, grants and tests.
3. The Supabase secret (service-role) key never enters the web app, a `NEXT_PUBLIC_` variable, a log or the repository.
4. Verify users with `getClaims` or `getUser`. `getSession` does not verify the token on the server.
5. Each Server Action parses its input and checks permission itself. A hidden button is not a control.
6. `security definer` functions set an empty `search_path`, check the caller first and revoke `execute` from `public`.
7. Users see safe messages. Database text goes to the server log only.
8. Personal files live in private buckets and open through short-lived links.
9. Test data is synthetic.

## Main threats

| Threat                                    | Answer                                                                                | Milestone |
| ----------------------------------------- | ------------------------------------------------------------------------------------- | --------- |
| Reading another institute's data          | RLS plus foreign keys that include the institute                                      | M2 on     |
| A teacher opening another batch           | Assigned scope checked in policies                                                    | M3 on     |
| A parent opening another child            | Linked scope checked in policies                                                      | M4        |
| Giving oneself a role                     | Roles change only through a function that needs `users.manage`, with an audit entry   | M2        |
| Double or altered payments                | Idempotency key, unique references, no direct writes, void instead of delete          | M6        |
| Reading answers before or during an exam  | Keys in a separate table with no student policy; the paper function leaves them out   | M8        |
| Extending exam time by changing the clock | The server sets and checks the deadline                                               | M8        |
| Harmful uploads                           | Type and size limits per bucket, generated names, downloads instead of inline display | M4, M7    |
| Password guessing                         | Supabase Auth rate limits, and one neutral sign-in error                              | M2        |
| Hiding traces                             | Audit entries cannot be edited or deleted by any application role                     | M2        |

A full review against these points is part of Milestone 10.
