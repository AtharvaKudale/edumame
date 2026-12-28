# Project status

**Updated:** 28 December 2026. **Milestone:** 0 to 10 are built and await the owner's review.

## Completed

All web features of Phase 1 work on the local stack with synthetic data: 54 of 55 are Tested and 1 (mobile apps) is in
progress. The [feature matrix](FEATURE_MATRIX.md) and [changelog](CHANGELOG.md) list them. The code is on the branch
`main`, which runs on the hosted site. An audit against the specification found nine features with a missing part (1, 8, 19, 27, 30, 31,
40, 49 and 50). They were marked Tested too early. The missing parts are now built and tested.

## Pending

- The owner's review of version 0.3.0 on the hosted site, and answers to the open questions in [DECISIONS.md](DECISIONS.md).
- The Android app: the first version is on the branch `build/android`, in the folder `mobile`. See [mobile/README.md](../mobile/README.md).
- iOS, after Android.

## Android app

Version 0.1.0 covers students, parents and teachers. It was tested on an emulator with Android 17 and not yet on a real
phone. Testing found and fixed these faults before the first release:

- The assignments screens could not load, because two of the 37 data requests were ambiguous.
- Every time on screen failed for an institute with an older zone name, such as Asia/Calcutta, which the website offers.
- An app that stayed open overnight would have offered yesterday for attendance.
- A failed refresh replaced the whole screen, and what the person was typing was lost.

| Check                                                               | Result           |
| ------------------------------------------------------------------- | ---------------- |
| `flutter analyze`                                                   | No issue found   |
| `flutter test`                                                      | 26 of 26 passed  |
| Device tests as student, parent, teacher and accountant             | 6 of 6 passed    |
| 24 screens in light mode, dark mode, and 320 dp wide with 130% text | No text overflow |
| Color contrast of the theme, light and dark                         | 4.5 or more      |

## Web test results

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

The owner tries the Android app on a phone and reviews the web portals.
