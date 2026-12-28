# Phase 1 roadmap

Each milestone ends with the full checks, updated documents and a review. The next one starts after the owner approves.

Every milestone from 2 onward builds in the same order: migration with RLS, database tests, generated types, queries and
actions, pages, end-to-end tests.

| Milestone                       | Features                    | Depends on | Done when                                                                                               | State           |
| ------------------------------- | --------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- | --------------- |
| 0. Planning and architecture    |                             |            | Documents are reviewed                                                                                  | Awaiting review |
| 1. Project foundation           |                             | 0          | Build, lint, types and tests pass; layout reviewed                                                      | Awaiting review |
| 2. Authentication and institute | 1–4, 6, 41 (start), 51, 55  | 1          | An invited user signs in and sees only what the role allows; two-institute isolation tests pass         | Next            |
| 3. Academic foundation          | 5, 14, 15, 17               | 2          | A year, course and batch can be set up, and a teacher sees only allocated ones                          | Not started     |
| 4. Admissions and students      | 7–13, 42, 52, 53            | 3          | An enquiry becomes one enrolled student with a linked guardian, also when conversion is repeated        | Not started     |
| 5. Timetable and attendance     | 16, 18–20, 44 (part)        | 4          | A teacher submits a scheduled class, and student and parent see it                                      | Not started     |
| 6. Fees                         | 21–25, 27, 43               | 4          | A payment updates the balance and gives one receipt, also under repeated and parallel requests          | Not started     |
| 7. Learning                     | 28–34                       | 4          | Published content reaches the right batch, and an assignment is submitted, marked and returned          | Not started     |
| 8. Examinations                 | 35–40                       | 4          | An eligible student sits a timed exam and sees the result only after publication                        | Not started     |
| 9. Portals and communication    | 26, 45–47, 54               | 5, 6, 7, 8 | All six portals are complete, with announcements, notifications and reminders                           | Not started     |
| 10. Reporting and readiness     | 6 (rest), 49, 50, 55 (rest) | 9          | Reports match the records, the security and accessibility reviews are closed and a restore is rehearsed | Not started     |

Feature 48 (mobile apps) belongs to Phase 2.

## Milestone 2 in detail

1. Start the local Supabase stack and add the first migration: `app` schema, institutes, settings, profiles,
   memberships, roles, permissions, staff and audit log.
2. Add the RLS helpers and policies, and seed the permissions from the catalogue.
3. Write pgTAP tests with two institutes, all six roles and a disabled member.
4. Generate `src/types/database.ts`.
5. Build sign-in, invitation, password recovery and sign-out, with server-side guards.
6. Add the `(dashboard)` area on `AppShell`, and replace `/login`'s notice.
7. Build institute settings, users and roles, staff and the audit log.
8. Show dashboard counts from real records.
9. Test each role end to end.

Fee assignment at the end of admission needs Milestone 6. Until then, conversion ends with an enrollment, and invoices
are issued from it once fees exist.
