# Project status

**Updated:** 28 December 2026. **Milestone:** 0 to 10 are built and await the owner's review.

## Completed

All web features of Phase 1 work on the local stack with synthetic data: 54 of 55 are Tested and 1 (mobile apps) is
deferred. The [feature matrix](FEATURE_MATRIX.md) and [changelog](CHANGELOG.md) list them. The code is on the branch
`build/phase-1`.

## Pending

- Finish the hosted project: [Deployment](DEPLOYMENT.md), only the email server is open. Its database is ready: tables, policies,
  functions, buckets and jobs match the tested local database. It holds the
  institute and its first administrator.
- The owner's review, and answers to the open questions in [DECISIONS.md](DECISIONS.md).
- The merge into `main`, which publishes the site and needs the owner's approval.

## Test results

Run on Windows 11 with Node.js 24 on 28 December 2026, against the local stack:

| Check                                                       | Result                                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | Passed                                                           |
| `npm test`                                                  | 65 of 65 passed                                                  |
| Database tests                                              | 313 of 313 passed, 9 files                                       |
| `npm run build`                                             | Passed                                                           |
| `npm run test:e2e` (Chrome, desktop and phone)              | 61 passed, 11 skipped because one screen size is enough for them |
| Accessibility, WCAG A and AA, 25 pages                      | No violation found by axe                                        |
| `npm audit`                                                 | 0 known vulnerabilities                                          |
| Backup and restore on the local stack                       | All rows and rules matched                                       |

Speed with 3,000 students and 240,000 attendance records, database time only: lists and personal pages under 10 ms, parent
attendance totals 76 ms, dues report 165 ms, 90-day attendance report for an administrator 1 second.

[Known issues](KNOWN_ISSUES.md) lists what is open.

## Next recommended task

Finish the hosted setup, then review each portal there.
