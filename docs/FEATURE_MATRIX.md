# Feature matrix

All 55 features from the specification. Each acceptance criterion must hold before a feature becomes Verified.

**Status values:** Not started, In progress, Implemented, Tested, Verified, Deferred, Blocked. An interface alone never
counts as Implemented: the feature needs its database rules, server logic and interface.

**Now:** 54 not started, 1 deferred. The foundation supplies the menu, layout and permission catalogue that features will
use, but no feature works yet.

## Module A: Access and institute administration

| #   | Feature                                        | Milestone | Acceptance criterion                                                                                            | Status      |
| --- | ---------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | Institute profile and branding                 | M2        | An administrator edits the name, logo, contacts and settings; every portal shows them; other roles cannot edit. | Not started |
| 2   | Authentication and account recovery            | M2        | An invited user activates an account, signs in, resets a password and signs out. A disabled user is refused.    | Not started |
| 3   | Role-based access control                      | M2        | Every grant in the role matrix has a passing allow test and deny test in the database.                          | Not started |
| 4   | Staff management                               | M2        | An administrator adds staff and gives roles. Marking someone as left removes access at once.                    | Not started |
| 5   | Academic year, term and academic configuration | M3        | Years and terms cannot overlap. One year is current. Other modules pick from these records.                     | Not started |
| 6   | Administrative dashboard                       | M2, M10   | Counts come from authorized records and link to them. M2 shows users and staff; later milestones add their own. | Not started |

## Module B: Admissions CRM and student lifecycle

| #   | Feature                       | Milestone | Acceptance criterion                                                                                               | Status      |
| --- | ----------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------ | ----------- |
| 7   | Enquiry management            | M4        | Staff record an enquiry with source, course, status and owner. A repeated phone number gives a warning.            | Not started |
| 8   | Follow-up tracking            | M4        | Follow-ups keep notes, outcome and next date. Due and overdue ones appear in a list.                               | Not started |
| 9   | Admission pipeline            | M4        | Only allowed status moves succeed, and only an approver can approve or reject.                                     | Not started |
| 10  | Student registration          | M4        | Conversion creates the student, guardian link and enrollment in one transaction. A second attempt creates nothing. | Not started |
| 11  | Student records and documents | M4        | Authorized staff edit profiles and documents. A document link expires and others are refused.                      | Not started |
| 12  | Parent and guardian linking   | M4        | A parent sees linked children only. Removing the link ends access.                                                 | Not started |
| 13  | Enrollment and batch changes  | M4        | A change keeps history with a reason and respects batch capacity.                                                  | Not started |

## Module C: Academic operations and attendance

| #   | Feature                        | Milestone | Acceptance criterion                                                                             | Status      |
| --- | ------------------------------ | --------- | ------------------------------------------------------------------------------------------------ | ----------- |
| 14  | Course and subject management  | M3        | Courses hold subjects. Items in use are archived, not deleted.                                   | Not started |
| 15  | Batch management               | M3        | A batch belongs to a course and year and enforces its capacity.                                  | Not started |
| 16  | Timetable management           | M5        | Publishing refuses clashes of batch, teacher or room. Portals show published timetables only.    | Not started |
| 17  | Teacher allocation             | M3        | An allocation opens exactly that batch and subject to the teacher, and ending it closes access.  | Not started |
| 18  | Attendance recording           | M5        | A teacher submits attendance for an assigned class once. Students outside the batch are refused. | Not started |
| 19  | Attendance history and reports | M5        | Filters by date, student, batch and subject work. Corrections keep the old value and a reason.   | Not started |
| 20  | Academic calendar              | M5        | Published events reach their audience. Holidays are left out of attendance expectations.         | Not started |

## Module D: Fees and financial operations

| #   | Feature                            | Milestone | Acceptance criterion                                                                       | Status      |
| --- | ---------------------------------- | --------- | ------------------------------------------------------------------------------------------ | ----------- |
| 21  | Fee structures and installments    | M6        | Installments add up to the total. A structure in use is locked.                            | Not started |
| 22  | Student invoices and dues          | M6        | Paid, pending and overdue amounts match the transactions exactly.                          | Not started |
| 23  | Manual payment recording           | M6        | A repeated request or reference creates one payment. Overpayment is refused.               | Not started |
| 24  | Receipt generation                 | M6        | Each payment has one numbered receipt. Numbers have no gaps under parallel use.            | Not started |
| 25  | Approved discounts and adjustments | M6        | A request changes the balance only after someone else approves it.                         | Not started |
| 26  | Fee reminders                      | M9        | A scheduled job sends one reminder per installment and rule, to permitted recipients only. | Not started |
| 27  | Financial reporting                | M6        | Totals by period, course and batch match the payments and exclude voided ones.             | Not started |

## Module E: Learning management system

| #   | Feature                     | Milestone | Acceptance criterion                                                                    | Status      |
| --- | --------------------------- | --------- | --------------------------------------------------------------------------------------- | ----------- |
| 28  | Course content organization | M7        | Modules and lessons are ordered and visible only to the batches they are published to.  | Not started |
| 29  | Learning resources          | M7        | Files stay private. An enrolled student can open them and others cannot.                | Not started |
| 30  | Recorded video lessons      | M7        | An enrolled student plays a published video on desktop and mobile.                      | Not started |
| 31  | Assignment creation         | M7        | A teacher publishes an assignment with due date and marks to an assigned batch.         | Not started |
| 32  | Assignment submissions      | M7        | The server records the time and marks late work. Students cannot see each other's work. | Not started |
| 33  | Assignment evaluation       | M7        | Marks stay within the maximum, and students see them only after publication.            | Not started |
| 34  | Basic learning progress     | M7        | Students mark lessons done. Teachers see progress for assigned batches.                 | Not started |

## Module F: Online examinations and results

| #   | Feature                             | Milestone | Acceptance criterion                                                                          | Status      |
| --- | ----------------------------------- | --------- | --------------------------------------------------------------------------------------------- | ----------- |
| 35  | Question bank                       | M8        | Questions have type, marks and key. No student request returns a key.                         | Not started |
| 36  | Exam creation and scheduling        | M8        | An exam needs questions, window, duration and batches before it can be published.             | Not started |
| 37  | Student examination interface       | M8        | Only eligible students start inside the window. Answers save as they go and survive a reload. | Not started |
| 38  | Objective and subjective evaluation | M8        | Objective answers are scored by the server. Written answers wait for a teacher.               | Not started |
| 39  | Results publication                 | M8        | Students and parents see nothing before publication. Publication is audited.                  | Not started |
| 40  | Academic performance reports        | M8        | Marks by exam, subject, student and batch match the stored results.                           | Not started |

## Module G: User portals and communication

| #   | Feature                         | Milestone  | Acceptance criterion                                                              | Status      |
| --- | ------------------------------- | ---------- | --------------------------------------------------------------------------------- | ----------- |
| 41  | Administrator web portal        | M2 to M10  | Every administrator page works and denies other roles.                            | Not started |
| 42  | Admission staff portal          | M4         | Admission staff complete the admission workflow without other access.             | Not started |
| 43  | Accountant portal               | M6         | An accountant completes the fee workflow without other access.                    | Not started |
| 44  | Teacher portal                  | M5, M7, M8 | A teacher reaches assigned classes only.                                          | Not started |
| 45  | Student portal                  | M9         | A student sees personal records only, across all modules.                         | Not started |
| 46  | Parent portal                   | M9         | A parent switches between linked children and sees permitted records only.        | Not started |
| 47  | Notifications and announcements | M9         | A notice reaches its audience only. New items appear without a reload.            | Not started |
| 48  | Cross-platform access           | Phase 2    | The web app works on desktop, tablet and phone browsers. Mobile apps are Phase 2. | Deferred    |

## Module H: Reports, security and platform operations

| #   | Feature                                              | Milestone  | Acceptance criterion                                                             | Status      |
| --- | ---------------------------------------------------- | ---------- | -------------------------------------------------------------------------------- | ----------- |
| 49  | Operational reports                                  | M10        | Reports respect role and institute and match the source records.                 | Not started |
| 50  | PDF and spreadsheet report exports                   | M10        | Exports hold the same rows as the screen, under the same permissions. Needs Q10. | Not started |
| 51  | Institute-level tenant isolation                     | M2 onward  | Tests with two institutes show no read or write across them, for every table.    | Not started |
| 52  | Secure transactional business operations             | M4, M6, M8 | Each operation in the API contracts succeeds or fails as a whole.                | Not started |
| 53  | Protected file storage                               | M4, M7     | No bucket with personal or learning files is public.                             | Not started |
| 54  | Realtime updates and scheduled tasks                 | M9         | Subscriptions respect RLS. Jobs can run twice without a double effect.           | Not started |
| 55  | Auditability, backups, reliability and error logging | M2, M10    | Sensitive changes are logged and cannot be edited. A restore has been rehearsed. | Not started |

Feature 48 is deferred for the mobile apps only. Responsive web access is tested with every page.
