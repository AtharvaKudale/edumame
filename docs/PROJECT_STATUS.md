# Project status

**Updated:** 28 December 2026. **Milestone:** 0 to 10 are built and await the owner's review.

## Completed

All web features of Phase 1 work on the local stack with synthetic data: 54 of 55 are Tested and 1 (mobile apps) is
deferred. The [feature matrix](FEATURE_MATRIX.md) and [changelog](CHANGELOG.md) list them. The code is on the branch
`build/web-complete`. An audit against the specification found nine features with a missing part (1, 8, 19, 27, 30, 31,
40, 49 and 50). They were marked Tested too early. The missing parts are now built and tested.

## Pending

- The release of version 0.3.0, which needs the owner's approval: apply migration `20261228170000_complete_web.sql` to the
  hosted database, then merge into `main`. The live site still runs version 0.2.0.
- The owner's review, and answers to the open questions in [DECISIONS.md](DECISIONS.md).
- Android and iOS start after the owner accepts the web application.

## Test results

Run on Windows 11 with Node.js 24 on 28 December 2026, against the local stack:

| Check                                                       | Result                                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | Passed                                                           |
| `npm test`                                                  | 75 of 75 passed                                                  |
| Database tests                                              | 351 of 351 passed, 10 files                                      |
| `npm run build`                                             | Passed                                                           |
| `npm run test:e2e` (Chrome, desktop and phone)              | 62 passed, 12 skipped because one screen size is enough for them |
| Accessibility, WCAG A and AA, 25 pages                      | No violation found by axe                                        |
| `npm audit`                                                 | 0 known vulnerabilities                                          |
| Backup and restore on the local stack                       | All rows and rules matched                                       |

Speed with 3,000 students and 240,000 attendance records, database time only: lists and personal pages under 10 ms, parent
attendance totals 76 ms, dues and payments reports under 0.5 seconds, 90-day attendance reports for an administrator 1 to 2 seconds.

[Known issues](KNOWN_ISSUES.md) lists what is open.

## Next recommended task

Release version 0.3.0, then review each portal on the hosted site.
