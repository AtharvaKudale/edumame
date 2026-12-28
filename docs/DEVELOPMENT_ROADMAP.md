# Phase 1 roadmap

Each milestone ends with the full checks, updated documents and a review. The next one starts after the owner approves. On 28 December 2026 the owner
asked for milestones 2 to 10 to be built without further questions, so they await one joint review.

Every milestone from 2 onward builds in the same order: migration with RLS, database tests, generated types, queries and
actions, pages, end-to-end tests.

| Milestone                       | Features                    | Depends on | Done when                                                                                               | State |
| ------------------------------- | --------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- | ----- |
| 0. Planning and architecture    |                             |            | Documents are reviewed                                                                                  | Built |
| 1. Project foundation           |                             | 0          | Build, lint, types and tests pass; layout reviewed                                                      | Built |
| 2. Authentication and institute | 1–4, 6, 41 (start), 51, 55  | 1          | An invited user signs in and sees only what the role allows; two-institute isolation tests pass         | Built |
| 3. Academic foundation          | 5, 14, 15, 17               | 2          | A year, course and batch can be set up, and a teacher sees only allocated ones                          | Built |
| 4. Admissions and students      | 7–13, 42, 52, 53            | 3          | An enquiry becomes one enrolled student with a linked guardian, also when conversion is repeated        | Built |
| 5. Timetable and attendance     | 16, 18–20, 44 (part)        | 4          | A teacher submits a scheduled class, and student and parent see it                                      | Built |
| 6. Fees                         | 21–25, 27, 43               | 4          | A payment updates the balance and gives one receipt, also under repeated and parallel requests          | Built |
| 7. Learning                     | 28–34                       | 4          | Published content reaches the right batch, and an assignment is submitted, marked and returned          | Built |
| 8. Examinations                 | 35–40                       | 4          | An eligible student sits a timed exam and sees the result only after publication                        | Built |
| 9. Portals and communication    | 26, 45–47, 54               | 5, 6, 7, 8 | All six portals are complete, with announcements, notifications and reminders                           | Built |
| 10. Reporting and readiness     | 6 (rest), 49, 50, 55 (rest) | 9          | Reports match the records, the security and accessibility reviews are closed and a restore is rehearsed | Built |

Feature 48 (mobile apps) belongs to Phase 2.

## Next

1. Apply the migrations to the hosted Supabase project and finish the settings in [DEPLOYMENT.md](DEPLOYMENT.md).
2. Owner review of all six portals on the hosted site, and answers to the open questions in [DECISIONS.md](DECISIONS.md).
3. Merge `build/phase-1` into `main`, which publishes the site through Vercel.
