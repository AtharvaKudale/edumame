# Project status

**Updated:** 28 December 2026. **Milestone:** 0 and 1 are complete and await the owner's review.

## Completed

- Read the full specification and prepared the planning documents.
- Set up the web project, theme, shared components, portal frame and layout preview.
- Set up the Supabase clients and local configuration, private-by-default routing, security headers, tests and CI file.

No business feature works yet: 54 of 55 are not started and 1 is deferred.

## Pending

- The owner's review of the architecture, the schema and the role matrix.
- Milestones 2 to 10.

## Blockers

| Blocker                     | Stops                      | Does not stop                         |
| --------------------------- | -------------------------- | ------------------------------------- |
| No GitHub repository        | Running CI, pull requests  | Local work                            |
| No Supabase project or keys | Shared development backend | Milestone 2 on the local Docker stack |
| No Vercel project           | Preview deployments        | Everything before deployment          |

Open questions are in [DECISIONS.md](DECISIONS.md). [Known issues](KNOWN_ISSUES.md) lists what is not proven yet.

## Test results

Run on Windows 11 with Node.js 24.18.0 on 28 December 2026:

| Check                                          | Result                  |
| ---------------------------------------------- | ----------------------- |
| `npm run format:check`                         | Passed                  |
| `npm run lint`                                 | Passed, no warnings     |
| `npm run typecheck`                            | Passed                  |
| `npm test`                                     | 52 of 52 passed         |
| `npm run build`                                | Passed                  |
| `npm run test:e2e` (Chrome, desktop and phone) | 14 of 14 passed         |
| `npm audit`                                    | 0 known vulnerabilities |
| Database tests                                 | None exist yet          |

## Next recommended task

After approval, start Milestone 2 with the first migration, RLS and two-institute tests on the local Supabase stack. The
steps are in the [roadmap](DEVELOPMENT_ROADMAP.md).
