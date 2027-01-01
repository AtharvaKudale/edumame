# Role and permission matrix

Generated from `src/lib/permissions/catalogue.ts` by `npm run docs:permissions`. Do not edit it by hand:
a unit test fails when the two differ.

Each cell shows how far the permission reaches. An empty cell means denied.

| Scope     | Records reached                                                           |
| --------- | ------------------------------------------------------------------------- |
| institute | Every record of the user's institute                                      |
| branch    | Records of the batches and staff of the branch in the user's staff record |
| assigned  | Batches and subjects the teacher is allocated to                          |
| own       | The user's own records                                                    |
| linked    | Records of children linked to the guardian                                |

Rules that apply on top of the table:

- No permission ever reaches another institute.
- A user can hold several roles. The user then has the union of their grants.
- Students and parents see results only after publication, and invoices only after issue.
- The person who requests a fee adjustment cannot approve it.
- Administrators oversee fees but do not record payments. An administrator who also handles cash
  needs the accountant role, which leaves a trace in the audit log.
- Hiding a menu item is not a control. RLS policies and database functions make the binding check.

Some grants are defaults that wait for confirmation. See [DECISIONS.md](DECISIONS.md).

| Permission                   | Meaning                                                        | Administrator | Branch manager | Admission staff | Receptionist | Accountant | Teacher   | Librarian | Student   | Parent    |
| ---------------------------- | -------------------------------------------------------------- | ------------- | -------------- | --------------- | ------------ | ---------- | --------- | --------- | --------- | --------- |
| `institute.read`             | View institute profile                                         | institute     | institute      | institute       | institute    | institute  | institute | institute | institute | institute |
| `institute.manage`           | Edit institute profile, branding and settings                  | institute     |                |                 |              |            |           |           |           |           |
| `users.read`                 | View user accounts                                             | institute     |                |                 |              |            |           |           |           |           |
| `users.manage`               | Invite, disable and assign roles to users                      | institute     |                |                 |              |            |           |           |           |           |
| `staff.read`                 | View staff profiles                                            | institute     | branch         |                 |              |            |           |           |           |           |
| `staff.manage`               | Create and edit staff profiles                                 | institute     |                |                 |              |            |           |           |           |           |
| `staff_attendance.manage`    | Record and view attendance of staff                            | institute     |                |                 |              |            |           |           |           |           |
| `staff_leave.decide`         | View and decide leave applications of staff                    | institute     |                |                 |              |            |           |           |           |           |
| `staff_leave.request`        | Apply for own leave as staff and view own attendance           | own           | own            | own             | own          | own        | own       | own       |           |           |
| `live_classes.read`          | View live classes and recordings                               | institute     | branch         |                 |              |            | assigned  |           | own       | linked    |
| `live_classes.manage`        | Schedule live classes and add recordings                       | institute     |                |                 |              |            | assigned  |           |           |           |
| `discussions.read`           | Read class discussions and own doubts                          | institute     |                |                 |              |            | assigned  |           | own       |           |
| `discussions.write`          | Ask doubts, start discussions and reply                        | institute     |                |                 |              |            | assigned  |           | own       |           |
| `discussions.moderate`       | Hide posts in discussions                                      | institute     |                |                 |              |            | assigned  |           |           |           |
| `mentoring.assign`           | Choose the mentor of a student                                 | institute     |                |                 |              |            |           |           |           |           |
| `mentoring.read`             | View the mentor and shared notes                               | institute     |                |                 |              |            | assigned  |           | own       | linked    |
| `mentoring.write`            | Write notes about students as their mentor                     |               |                |                 |              |            | assigned  |           |           |           |
| `recruitment.manage`         | Manage job openings and applicants                             | institute     |                |                 |              |            |           |           |           |           |
| `payroll.manage`             | Set pay terms, prepare payslips and record that they were paid | institute     |                |                 |              | institute  |           |           |           |           |
| `payroll.approve`            | Approve payslips and reopen approved ones                      | institute     |                |                 |              |            |           |           |           |           |
| `payslips.read`              | View own approved payslips                                     | own           | own            | own             | own          | own        | own       | own       |           |           |
| `audit.read`                 | View audit logs                                                | institute     |                |                 |              |            |           |           |           |           |
| `academics.read`             | View years, terms, courses and subjects                        | institute     | institute      | institute       | institute    | institute  | institute | institute | own       | linked    |
| `academics.manage`           | Edit years, terms, courses and subjects                        | institute     |                |                 |              |            |           |           |           |           |
| `batches.read`               | View batches                                                   | institute     | branch         | institute       | institute    | institute  | assigned  | institute | own       | linked    |
| `batches.manage`             | Create and edit batches                                        | institute     |                |                 |              |            |           |           |           |           |
| `teacher_assignments.manage` | Allocate teachers to batches and subjects                      | institute     |                |                 |              |            |           |           |           |           |
| `timetable.read`             | View published timetables                                      | institute     | branch         |                 |              |            | assigned  |           | own       | linked    |
| `timetable.manage`           | Edit and publish timetables                                    | institute     |                |                 |              |            |           |           |           |           |
| `calendar.read`              | View the academic calendar                                     | institute     | institute      | institute       | institute    | institute  | institute | institute | institute | institute |
| `calendar.manage`            | Edit the academic calendar                                     | institute     |                |                 |              |            |           |           |           |           |
| `join_requests.manage`       | View and decide requests to join the institute                 | institute     |                | institute       |              |            |           |           |           |           |
| `enquiries.read`             | View enquiries and follow-ups                                  | institute     |                | institute       | institute    |            |           |           |           |           |
| `enquiries.manage`           | Create and update enquiries and follow-ups                     | institute     |                | institute       | institute    |            |           |           |           |           |
| `applications.read`          | View admission applications                                    | institute     |                | institute       | institute    |            |           |           |           |           |
| `applications.manage`        | Create and review applications                                 | institute     |                | institute       |              |            |           |           |           |           |
| `applications.approve`       | Approve or reject applications                                 | institute     |                |                 |              |            |           |           |           |           |
| `admissions.convert`         | Convert an approved application to a student                   | institute     |                | institute       |              |            |           |           |           |           |
| `students.read`              | View student profiles                                          | institute     | branch         | institute       | institute    | institute  | assigned  | institute | own       | linked    |
| `students.manage`            | Create and edit student profiles                               | institute     |                | institute       |              |            |           |           |           |           |
| `student_documents.read`     | View student documents                                         | institute     |                | institute       |              |            |           |           |           |           |
| `student_documents.manage`   | Upload and verify student documents                            | institute     |                | institute       |              |            |           |           |           |           |
| `guardians.read`             | View guardians                                                 | institute     | branch         | institute       | institute    | institute  |           |           |           |           |
| `guardians.manage`           | Edit guardians and link them to students                       | institute     |                | institute       |              |            |           |           |           |           |
| `enrollments.read`           | View enrollments and their history                             | institute     | branch         | institute       | institute    | institute  | assigned  | institute | own       | linked    |
| `enrollments.manage`         | Change batch or enrollment status                              | institute     |                | institute       |              |            |           |           |           |           |
| `student_cards.read`         | View student ID cards                                          | institute     |                | institute       |              |            |           |           | own       | linked    |
| `student_cards.manage`       | Issue and block student ID cards                               | institute     |                | institute       |              |            |           |           |           |           |
| `certificates.read`          | View certificates                                              | institute     |                | institute       |              |            |           |           | own       | linked    |
| `certificates.manage`        | Issue and revoke certificates                                  | institute     |                | institute       |              |            |           |           |           |           |
| `leave.read`                 | View leave applications of students                            | institute     | branch         |                 |              |            | assigned  |           | own       | linked    |
| `leave.request`              | Apply for leave                                                |               |                |                 |              |            |           |           | own       | linked    |
| `leave.decide`               | Approve or reject leave applications                           | institute     | branch         |                 |              |            | assigned  |           |           |           |
| `attendance.read`            | View attendance                                                | institute     | branch         |                 |              |            | assigned  |           | own       | linked    |
| `attendance.record`          | Record and submit attendance                                   | institute     |                |                 |              |            | assigned  |           |           |           |
| `attendance.correct`         | Correct submitted attendance after the edit window             | institute     |                |                 |              |            |           |           |           |           |
| `check_in.manage`            | Set the places where students can check in                     | institute     |                |                 |              |            |           |           |           |           |
| `check_in.create`            | Check in at the institute with the phone                       |               |                |                 |              |            |           |           | own       |           |
| `fee_structures.read`        | View fee structures                                            | institute     |                | institute       |              | institute  |           |           |           |           |
| `fee_structures.manage`      | Edit fee structures                                            |               |                |                 |              | institute  |           |           |           |           |
| `invoices.read`              | View invoices and dues                                         | institute     | branch         |                 |              | institute  |           |           | own       | linked    |
| `invoices.manage`            | Issue and cancel invoices                                      |               |                |                 |              | institute  |           |           |           |           |
| `payments.read`              | View payments and receipts                                     | institute     | branch         |                 |              | institute  |           |           | own       | linked    |
| `payments.record`            | Record payments and issue receipts                             |               |                |                 |              | institute  |           |           |           |           |
| `payments.void`              | Void a recorded payment                                        | institute     |                |                 |              |            |           |           |           |           |
| `payments.reconcile`         | Compare payments with bank statements and count cash           | institute     |                |                 |              | institute  |           |           |           |           |
| `adjustments.request`        | Request a discount or correction                               |               |                |                 |              | institute  |           |           |           |           |
| `adjustments.approve`        | Approve a discount or correction                               | institute     |                |                 |              |            |           |           |           |           |
| `content.read`               | View learning content                                          | institute     |                |                 |              |            | assigned  |           | own       |           |
| `content.manage`             | Create and publish learning content                            |               |                |                 |              |            | assigned  |           |           |           |
| `assignments.read`           | View assignments                                               | institute     |                |                 |              |            | assigned  |           | own       | linked    |
| `assignments.manage`         | Create and publish assignments                                 |               |                |                 |              |            | assigned  |           |           |           |
| `submissions.read`           | View assignment submissions and feedback                       | institute     |                |                 |              |            | assigned  |           | own       |           |
| `submissions.create`         | Submit an assignment                                           |               |                |                 |              |            |           |           | own       |           |
| `submissions.evaluate`       | Mark submissions and give feedback                             |               |                |                 |              |            | assigned  |           |           |           |
| `progress.read`              | View learning progress                                         | institute     |                |                 |              |            | assigned  |           | own       |           |
| `questions.manage`           | View and edit question banks and answer keys                   | institute     |                |                 |              |            | assigned  |           |           |           |
| `exams.read`                 | View published exams                                           | institute     |                |                 |              |            | assigned  |           | own       | linked    |
| `exams.manage`               | Create, schedule and publish exams                             | institute     |                |                 |              |            | assigned  |           |           |           |
| `exams.attempt`              | Attempt an eligible exam                                       |               |                |                 |              |            |           |           | own       |           |
| `exams.evaluate`             | Evaluate exam attempts                                         | institute     |                |                 |              |            | assigned  |           |           |           |
| `results.read`               | View results                                                   | institute     |                |                 |              |            | assigned  |           | own       | linked    |
| `results.publish`            | Publish results                                                | institute     |                |                 |              |            | assigned  |           |           |           |
| `planner.read`               | View a study plan                                              |               |                |                 |              |            |           |           | own       | linked    |
| `planner.write`              | Write the own study plan                                       |               |                |                 |              |            |           |           | own       |           |
| `current_affairs.read`       | Read current affairs                                           | institute     |                |                 |              |            | institute |           | institute | institute |
| `current_affairs.manage`     | Write current affairs                                          | institute     |                |                 |              |            | institute |           |           |           |
| `leaderboards.read`          | View badges and leaderboards                                   | institute     |                |                 |              |            | assigned  |           | own       | linked    |
| `helpdesk.use`               | Open help tickets and follow the own ones                      | own           | own            | own             | own          | own        | own       | own       | own       | own       |
| `helpdesk.manage`            | Answer and assign every help ticket                            | institute     |                |                 | institute    |            |           |           |           |           |
| `announcements.read`         | View announcements addressed to the user                       | own           | own            | own             | own          | own        | own       | own       | own       | own       |
| `announcements.publish`      | Publish announcements                                          | institute     |                |                 |              |            | assigned  |           |           |           |
| `notifications.read`         | View own notifications                                         | own           | own            | own             | own          | own        | own       | own       | own       | own       |
| `reports.admissions`         | Run and export admission reports                               | institute     |                | institute       |              |            |           |           |           |           |
| `reports.attendance`         | Run and export attendance reports                              | institute     |                |                 |              |            | assigned  |           |           |           |
| `reports.finance`            | Run and export financial reports                               | institute     |                |                 |              | institute  |           |           |           |           |
| `reports.academics`          | Run and export academic reports                                | institute     |                |                 |              |            | assigned  |           |           |           |
