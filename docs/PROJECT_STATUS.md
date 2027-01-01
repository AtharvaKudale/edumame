# Project status

**Updated:** 1 January 2027. **Milestone:** 0 to 10 are built and await the owner's review.

## Completed

All web features of Phase 1 work on the local stack with synthetic data: 54 of 55 are Tested and 1 (mobile apps) is
deferred. The [feature matrix](FEATURE_MATRIX.md) and [changelog](CHANGELOG.md) list them. An audit against the specification found nine features with a missing part (1, 8, 19, 27, 30, 31,
40, 49 and 50). They were marked Tested too early. The missing parts are now built and tested.

## Pending

- Version 0.8.0 (practice questions, course progress, lessons that open on a date, returned work, live class tools, videos
  on Bunny Stream) was released on 31 December 2026 with the owner's approval. No video was uploaded to the real Bunny
  account yet.
- Version 0.8.1 with the corrections of the review (branch `build/bug-fixes`, migration `20270101100000_bug_fixes.sql`) waits
  for the owner's approval to release it.
- Versions 0.4.0 to 0.7.0 were released on 29 December 2026 with the owner's approval.
- A video server for live classes, which the owner has to choose and pay for. See [DEPLOYMENT.md](DEPLOYMENT.md).
- The owner chose more features on 28 December 2026. All of them are built: small additions; branches,
  departments and reconciliation; ID cards, certificates, leave, QR and GPS attendance, staff attendance, more roles,
  payroll and recruitment. RFID, biometric and face attendance are left out for now. The owner will add them later.
- Video tools, live classes, doubts, mentoring, exam extensions, paper exams, ranks, planner, badges and helpdesk are
  built too. Online payments, accounting, outside messages and online
  sales are decided later.
- The owner's review, and answers to the open questions in [DECISIONS.md](DECISIONS.md).
- An Android app exists on the branch `build/android`. iOS has not started.

## Test results

Run on Windows 11 with Node.js 24 on 1 January 2027, against the local stack:

| Check                                                       | Result                                                                                                                                                                                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | Passed                                                                                                                                                                                                           |
| `npm test`                                                  | 128 of 128 passed                                                                                                                                                                                                |
| Database tests                                              | 1114 of 1114 passed, 28 files                                                                                                                                                                                    |
| `npm run build`                                             | Passed                                                                                                                                                                                                           |
| `npm run test:e2e` (Chrome, desktop and phone)              | 96 passed, 4 failed and 40 skipped because one screen size is enough for them. The four files of the failures passed in a second run, 25 of 25: a local service had stopped and the computer was short of memory |
| Accessibility, WCAG A and AA, 25 pages                      | No violation found by axe                                                                                                                                                                                        |
| `npm audit`                                                 | 0 known vulnerabilities                                                                                                                                                                                          |
| Backup and restore on the local stack                       | All rows and rules matched                                                                                                                                                                                       |

Speed with 3,000 students and 240,000 attendance records, database time only: lists and personal pages under 10 ms, parent
attendance totals 76 ms, dues and payments reports under 0.5 seconds, 90-day attendance reports for an administrator 1 to 2 seconds.

[Known issues](KNOWN_ISSUES.md) lists what is open.

## Next recommended task

Connect a video server for live classes, then test the Android app against this version.
