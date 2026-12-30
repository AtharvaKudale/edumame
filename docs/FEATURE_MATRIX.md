# Feature matrix

All 55 features from the specification. Each acceptance criterion must hold before a feature becomes Verified.

**Status values:** Not started, In progress, Implemented, Tested, Verified, Deferred, Blocked. An interface alone never
counts as Implemented: the feature needs its database rules, server logic and interface.

**Now:** 54 Tested, 1 in progress. Tested means that the database rules, server logic and interface exist and that
automated tests pass on the local stack. Version 0.3.1 is on the hosted site. Version 0.4.0 completes features 26 and 45
and waits for release. A feature becomes Verified when the owner has accepted it on the hosted site.

## Module A: Access and institute administration

| #   | Feature                                        | Milestone | Acceptance criterion                                                                                            | Status |
| --- | ---------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Institute profile and branding                 | M2        | An administrator edits the name, logo, contacts and settings; every portal shows them; other roles cannot edit. | Tested |
| 2   | Authentication and account recovery            | M2        | An invited user activates an account, signs in, resets a password and signs out. A disabled user is refused.    | Tested |
| 3   | Role-based access control                      | M2        | Every grant in the role matrix has a passing allow test and deny test in the database.                          | Tested |
| 4   | Staff management                               | M2        | An administrator adds staff and gives roles. Marking someone as left removes access at once.                    | Tested |
| 5   | Academic year, term and academic configuration | M3        | Years and terms cannot overlap. One year is current. Other modules pick from these records.                     | Tested |
| 6   | Administrative dashboard                       | M2, M10   | Counts come from authorized records and link to them. M2 shows users and staff; later milestones add their own. | Tested |

## Module B: Admissions CRM and student lifecycle

| #   | Feature                       | Milestone | Acceptance criterion                                                                                               | Status |
| --- | ----------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------ | ------ |
| 7   | Enquiry management            | M4        | Staff record an enquiry with source, course, status and owner. A repeated phone number gives a warning.            | Tested |
| 8   | Follow-up tracking            | M4        | Follow-ups keep notes, outcome and next date. Due and overdue ones appear in a list.                               | Tested |
| 9   | Admission pipeline            | M4        | Only allowed status moves succeed, and only an approver can approve or reject.                                     | Tested |
| 10  | Student registration          | M4        | Conversion creates the student, guardian link and enrollment in one transaction. A second attempt creates nothing. | Tested |
| 11  | Student records and documents | M4        | Authorized staff edit profiles and documents. A document link expires and others are refused.                      | Tested |
| 12  | Parent and guardian linking   | M4        | A parent sees linked children only. Removing the link ends access.                                                 | Tested |
| 13  | Enrollment and batch changes  | M4        | A change keeps history with a reason and respects batch capacity.                                                  | Tested |

## Module C: Academic operations and attendance

| #   | Feature                        | Milestone | Acceptance criterion                                                                             | Status |
| --- | ------------------------------ | --------- | ------------------------------------------------------------------------------------------------ | ------ |
| 14  | Course and subject management  | M3        | Courses hold subjects. Items in use are archived, not deleted.                                   | Tested |
| 15  | Batch management               | M3        | A batch belongs to a course and year and enforces its capacity.                                  | Tested |
| 16  | Timetable management           | M5        | Publishing refuses clashes of batch, teacher or room. Portals show published timetables only.    | Tested |
| 17  | Teacher allocation             | M3        | An allocation opens exactly that batch and subject to the teacher, and ending it closes access.  | Tested |
| 18  | Attendance recording           | M5        | A teacher submits attendance for an assigned class once. Students outside the batch are refused. | Tested |
| 19  | Attendance history and reports | M5        | Filters by date, student, batch and subject work. Corrections keep the old value and a reason.   | Tested |
| 20  | Academic calendar              | M5        | Published events reach their audience. Holidays are left out of attendance expectations.         | Tested |

## Module D: Fees and financial operations

| #   | Feature                            | Milestone | Acceptance criterion                                                                       | Status |
| --- | ---------------------------------- | --------- | ------------------------------------------------------------------------------------------ | ------ |
| 21  | Fee structures and installments    | M6        | Installments add up to the total. A structure in use is locked.                            | Tested |
| 22  | Student invoices and dues          | M6        | Paid, pending and overdue amounts match the transactions exactly.                          | Tested |
| 23  | Manual payment recording           | M6        | A repeated request or reference creates one payment. Overpayment is refused.               | Tested |
| 24  | Receipt generation                 | M6        | Each payment has one numbered receipt. Numbers have no gaps under parallel use.            | Tested |
| 25  | Approved discounts and adjustments | M6        | A request changes the balance only after someone else approves it.                         | Tested |
| 26  | Fee reminders                      | M9        | A scheduled job sends one reminder per installment and rule, to permitted recipients only. | Tested |
| 27  | Financial reporting                | M6        | Totals by period, course and batch match the payments and exclude voided ones.             | Tested |

## Module E: Learning management system

| #   | Feature                     | Milestone | Acceptance criterion                                                                    | Status |
| --- | --------------------------- | --------- | --------------------------------------------------------------------------------------- | ------ |
| 28  | Course content organization | M7        | Modules and lessons are ordered and visible only to the batches they are published to.  | Tested |
| 29  | Learning resources          | M7        | Files stay private. An enrolled student can open them and others cannot.                | Tested |
| 30  | Recorded video lessons      | M7        | An enrolled student plays a published video on desktop and mobile.                      | Tested |
| 31  | Assignment creation         | M7        | A teacher publishes an assignment with due date and marks to an assigned batch.         | Tested |
| 32  | Assignment submissions      | M7        | The server records the time and marks late work. Students cannot see each other's work. | Tested |
| 33  | Assignment evaluation       | M7        | Marks stay within the maximum, and students see them only after publication.            | Tested |
| 34  | Basic learning progress     | M7        | Students mark lessons done. Teachers see progress for assigned batches.                 | Tested |

## Module F: Online examinations and results

| #   | Feature                             | Milestone | Acceptance criterion                                                                          | Status |
| --- | ----------------------------------- | --------- | --------------------------------------------------------------------------------------------- | ------ |
| 35  | Question bank                       | M8        | Questions have type, marks and key. No student request returns a key.                         | Tested |
| 36  | Exam creation and scheduling        | M8        | An exam needs questions, window, duration and batches before it can be published.             | Tested |
| 37  | Student examination interface       | M8        | Only eligible students start inside the window. Answers save as they go and survive a reload. | Tested |
| 38  | Objective and subjective evaluation | M8        | Objective answers are scored by the server. Written answers wait for a teacher.               | Tested |
| 39  | Results publication                 | M8        | Students and parents see nothing before publication. Publication is audited.                  | Tested |
| 40  | Academic performance reports        | M8        | Marks by exam, subject, student and batch match the stored results.                           | Tested |

## Module G: User portals and communication

| #   | Feature                         | Milestone  | Acceptance criterion                                                                                                         | Status      |
| --- | ------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 41  | Administrator web portal        | M2 to M10  | Every administrator page works and denies other roles.                                                                       | Tested      |
| 42  | Admission staff portal          | M4         | Admission staff complete the admission workflow without other access.                                                        | Tested      |
| 43  | Accountant portal               | M6         | An accountant completes the fee workflow without other access.                                                               | Tested      |
| 44  | Teacher portal                  | M5, M7, M8 | A teacher reaches assigned classes only.                                                                                     | Tested      |
| 45  | Student portal                  | M9         | A student sees personal records only, across all modules.                                                                    | Tested      |
| 46  | Parent portal                   | M9         | A parent switches between linked children and sees permitted records only.                                                   | Tested      |
| 47  | Notifications and announcements | M9         | A notice reaches its audience only. New items appear without a reload.                                                       | Tested      |
| 48  | Cross-platform access           | Phase 2    | The web app works on desktop, tablet and phone browsers. The Android app covers students, parents and teachers. iOS follows. | In progress |

## Module H: Reports, security and platform operations

| #   | Feature                                              | Milestone  | Acceptance criterion                                                                                                    | Status |
| --- | ---------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------- | ------ |
| 49  | Operational reports                                  | M10        | Reports respect role and institute and match the source records.                                                        | Tested |
| 50  | PDF and spreadsheet report exports                   | M10        | Exports hold the same rows as the screen, under the same permissions. PDF is made with the print dialog of the browser. | Tested |
| 51  | Institute-level tenant isolation                     | M2 onward  | Tests with two institutes show no read or write across them, for every table.                                           | Tested |
| 52  | Secure transactional business operations             | M4, M6, M8 | Each operation in the API contracts succeeds or fails as a whole.                                                       | Tested |
| 53  | Protected file storage                               | M4, M7     | No bucket with personal or learning files is public.                                                                    | Tested |
| 54  | Realtime updates and scheduled tasks                 | M9         | Subscriptions respect RLS. Jobs can run twice without a double effect.                                                  | Tested |
| 55  | Auditability, backups, reliability and error logging | M2, M10    | Sensitive changes are logged and cannot be edited. A restore has been rehearsed.                                        | Tested |

Notes:

- Feature 30 plays uploaded, YouTube and Vimeo videos inside the lesson, and videos from Bunny Stream in several sizes. Other
  hosts open through a link.
- Feature 55: a backup was restored on the local stack. The hosted project has not been rehearsed yet.

Feature 48 is in progress for the Android app, and iOS is deferred. Responsive web access is tested with every page.
