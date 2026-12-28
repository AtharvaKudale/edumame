# Project status

**Updated:** 28 December 2026. **Milestone:** 0 to 10 are built and await the owner's review.

## Completed

All web features of Phase 1 work on the local stack with synthetic data: 54 of 55 are Tested and 1 (mobile apps) is
deferred. The [feature matrix](FEATURE_MATRIX.md) and [changelog](CHANGELOG.md) list them. An audit against the specification found nine features with a missing part (1, 8, 19, 27, 30, 31,
40, 49 and 50). They were marked Tested too early. The missing parts are now built and tested.

## Pending

- The release of versions 0.4.0 and 0.5.0, which needs the owner's approval. The live site runs version 0.3.1.
- The owner chose more features on 28 December 2026. Branches, departments and payment reconciliation are built. Next are
  ID cards, certificates, leave, attendance methods, payroll, HR and more roles; then the learning and exam
  extensions and helpdesk tickets. Online payments, accounting, outside messages and online sales are decided later.
- The owner's review, and answers to the open questions in [DECISIONS.md](DECISIONS.md).
- An Android app exists on the branch `build/android`. iOS has not started.

## Test results

Run on Windows 11 with Node.js 24 on 28 December 2026, against the local stack:

| Check                                                       | Result                                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | Passed                                                           |
| `npm test`                                                  | 84 of 84 passed                                                  |
| Database tests                                              | 470 of 470 passed, 11 files                                      |
| `npm run build`                                             | Passed                                                           |
| `npm run test:e2e` (Chrome, desktop and phone)              | 66 passed, 16 skipped because one screen size is enough for them |
| Accessibility, WCAG A and AA, 25 pages                      | No violation found by axe                                        |
| `npm audit`                                                 | 0 known vulnerabilities                                          |
| Backup and restore on the local stack                       | All rows and rules matched                                       |

Speed with 3,000 students and 240,000 attendance records, database time only: lists and personal pages under 10 ms, parent
attendance totals 76 ms, dues and payments reports under 0.5 seconds, 90-day attendance reports for an administrator 1 to 2 seconds.

[Known issues](KNOWN_ISSUES.md) lists what is open.

## Next recommended task

Release version 0.4.0, then build ID cards, certificates and leave.
