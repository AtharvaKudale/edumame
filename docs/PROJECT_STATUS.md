# Project status

**Updated:** 1 January 2027. **Milestone:** 0 to 10 are built and await the owner's review.

## Completed

All web features of Phase 1 work on the local stack with synthetic data: 54 of 55 are Tested and 1 (mobile apps) is
in progress. The [feature matrix](FEATURE_MATRIX.md) and [changelog](CHANGELOG.md) list them. An audit against the specification found nine features with a missing part (1, 8, 19, 27, 30, 31,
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
- The Android app is on the branch `build/android`, in the folder `mobile`. See [mobile/README.md](../mobile/README.md).
- iOS, after Android.

## Android app

Version 0.3.3 fits website version 0.8.1, and also works before migration `20270101100000`. It was tested on an emulator with Android 17 and not yet on a real phone. Photos
from the camera and the browser page of a live class were not part of the device tests. Testing found and fixed these faults before the first release:

- The assignments screens could not load, because two of the 37 data requests were ambiguous.
- Every time on screen failed for an institute with an older zone name, such as Asia/Calcutta, which the website offers.
- An app that stayed open overnight would have offered yesterday for attendance.
- A failed refresh replaced the whole screen, and what the person was typing was lost.

| Check                                                                                 | Result           |
| ------------------------------------------------------------------------------------- | ---------------- |
| `flutter analyze`                                                                     | No issue found   |
| `flutter test`                                                                        | 40 of 40 passed  |
| Device tests as student, parent, teacher, accountant and receptionist, 10 in two runs | 10 of 10 passed  |
| Device tests of live classes and lesson videos                                        | 3 of 3 passed    |
| 24 screens of version 0.1.0 in light mode, dark mode, and 320 dp wide with 130% text  | No text overflow |
| Color contrast of the theme, light and dark                                           | 4.5 or more      |

## Web test results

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
