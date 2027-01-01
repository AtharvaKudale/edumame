# API contracts

PostgreSQL functions that web and mobile clients call through Supabase RPC. The exact parameters are in the migrations and
in `src/types/database.ts`.

## Rules for every function

- The first step checks the caller's permission in the target institute. The institute is derived from the record, never
  trusted from the client.
- One call is one transaction. A failure leaves nothing behind.
- Rows that decide the outcome are locked before they are read.
- An audit entry is written in the same transaction.
- `execute` is revoked from `public` and `anon` and granted to `authenticated`. The four functions for visitors are the exception.

## Errors

A function raises an exception with one of these codes in `message`. The client shows its own text for the code and never
shows database text.

| Code             | Meaning                                         |
| ---------------- | ----------------------------------------------- |
| `not_permitted`  | The caller lacks the permission or the scope    |
| `not_found`      | No such record, or it is hidden from the caller |
| `invalid_state`  | The record's status does not allow this step    |
| `duplicate`      | The operation or record already exists          |
| `invalid_input`  | A value fails a rule                            |
| `window_closed`  | The exam or edit window is over                 |
| `limit_exceeded` | Capacity, attempts or amount is over the limit  |

A caller who may not see a record gets `not_found`, so the answer does not confirm that it exists.

## Functions

| Function                                                                                                   | Permission                                     | Result and key rules                                                                                          | Milestone |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------- |
| `set_member_roles(membership_id, role_keys)`                                                               | `users.manage`                                 | Replaces roles. Refuses to remove the last administrator.                                                     | M2        |
| `set_member_status(membership_id, status)`                                                                 | `users.manage`                                 | Enables or disables access, with the same safeguard.                                                          | M2        |
| `decide_application(application_id, decision, reason)`                                                     | `applications.approve`                         | Approves or rejects a reviewed application.                                                                   | M4        |
| `convert_application(application_id, batch_id, existing_student_id?)`                                      | `admissions.convert`                           | Creates student, guardian link and enrollment. Returns the same student on a repeat call. Reports lookalikes. | M4        |
| `list_join_institutes()`, `get_join_page(slug)`                                                            | visitors                                       | Institutes that take requests, and their courses.                                                             |           |
| `submit_join_request(slug, request)`                                                                       | visitors                                       | Returns the private token of the request. Limits stop a flood.                                                |           |
| `get_join_request(token)`                                                                                  | visitors                                       | Status and reason, without personal details.                                                                  |           |
| `admit_join_request(request_id, batch_id, existing_student_id?, confirm_new)`                              | `join_requests.manage`, `applications.approve` | Application, approval and admission in one step.                                                              |           |
| `forward_join_request(request_id, course_id, academic_year_id)`                                            | `join_requests.manage`, `applications.manage`  | Creates an application that waits for its review.                                                             |           |
| `approve_parent_request(request_id, student_id)`                                                           | `join_requests.manage`, `guardians.manage`     | Links the guardian. Refuses another email address of a known guardian.                                        |           |
| `approve_staff_request(request_id)`                                                                        | `join_requests.manage`, `users.manage`         | Closes the request after the invitation.                                                                      |           |
| `reject_join_request(request_id, reason)`                                                                  | `join_requests.manage`                         | The person reads the reason.                                                                                  |           |
| `finish_onboarding()`                                                                                      | signed in                                      | Ends the introduction of the own account.                                                                     |           |
| `change_enrollment(enrollment_id, batch_id?, status?, reason)`                                             | `enrollments.manage`                           | Checks capacity and writes history.                                                                           | M4        |
| `publish_timetable(timetable_id)`                                                                          | `timetable.manage`                             | Refuses clashes and lists them.                                                                               | M5        |
| `save_attendance(batch_id, subject_id, held_on, records, entry_id?, submit, reason?)`                      | `attendance.record`                            | Accepts students who were in the batch on that day only.                                                      | M5        |
| `save_attendance` with a reason, after submission                                                          | `attendance.correct`                           | Keeps the old value.                                                                                          | M5        |
| `issue_invoice(enrollment_id, fee_structure_id)`                                                           | `invoices.manage`                              | Copies items and installments and gives a number.                                                             | M6        |
| `record_payment(invoice_id, amount, method, reference_no, paid_on, key)`                                   | `payments.record`                              | Allocates to the oldest dues and issues a receipt. The same key returns the first result.                     | M6        |
| `void_payment(payment_id, reason)`                                                                         | `payments.void`                                | Restores the balance. The receipt stays, marked void.                                                         | M6        |
| `import_bank_statement(institute_id, account_name, file_name, lines)`                                      | `payments.reconcile`                           | Stores new deposits and matches the clear pairs.                                                              |
| `match_bank_lines(institute_id)`, `match_bank_line(line_id, payment_ids, note)`                            | `payments.reconcile`                           | Matches all clear pairs, or one deposit by hand.                                                              |
| `ignore_bank_line(line_id, note)`, `reopen_bank_line(line_id)`                                             | `payments.reconcile`                           | Marks a deposit that is not a fee, or undoes a decision.                                                      |
| `save_cash_count(institute_id, counted_on, counted, note)`                                                 | `payments.reconcile`                           | Stores the count of a day.                                                                                    |
| `request_adjustment(invoice_id, kind, amount, reason)`                                                     | `adjustments.request`                          | Has no effect on the balance yet.                                                                             | M6        |
| `decide_adjustment(adjustment_id, decision, note)`                                                         | `adjustments.approve`                          | Refuses the person who asked.                                                                                 | M6        |
| `submit_assignment(assignment_id, body, storage_path)`                                                     | `submissions.create`                           | Server time decides if it is late.                                                                            | M7        |
| `evaluate_submission(submission_id, marks, feedback, publish)`                                             | `submissions.evaluate`                         | Marks stay within the maximum.                                                                                | M7        |
| `return_submission(submission_id, comment)`                                                                | `submissions.evaluate`                         | Only the newest version without marks. Opens the task again for this student.                                 | LMS       |
| `save_lesson_question(id, lesson_id, position, prompt, options, correct, explanation)`                     | `content.manage`                               | Needs 2 to 8 options and one that is right.                                                                   | LMS       |
| `check_lesson_quiz(lesson_id, answers)`                                                                    | `submissions.create`                           | Returns the key after a try and keeps the best result. Only for open lessons.                                 | LMS       |
| `live_class_pulse(id, is_active)`, `live_class_board(id)`, `live_class_chat(id)`                           | in the class                                   | Polls, leaders, questions and hands. The pulse, every 20 seconds, also keeps the log.                         | LMS       |
| `send_live_message`, `raise_live_hand`, `ask_live_question`, `vote_live_question`, `vote_live_poll`        | in the class                                   | Only while the class is open. A quiz takes one answer, in time.                                               | LMS       |
| `open_live_poll`, `close_live_poll`, `settle_live_question`, `lower_live_hand`                             | `live_classes.manage`                          | For the people who run the class. A new poll closes the one before it.                                        | LMS       |
| `attendance_students(batch_id, on)`                                                                        | `attendance.record`                            | The students of a batch on a day, also those who changed the batch since.                                     | M5        |
| `count_unmarked_work(institute_id)`                                                                        | The caller's read access                       | Newest versions of work without marks.                                                                        | M7        |
| `live_class_log(id)`, `live_class_attendance(batch_id, subject_id, on)`                                    | `live_classes.manage`                          | Time in the class, and what it suggests for the attendance sheet.                                             | LMS       |
| `can_host_video(lesson_id, live_class_id)`, `start_hosted_video(host_id, title, lesson_id, live_class_id)` | teaches it                                     | For a lesson or a class that the caller manages.                                                              | LMS       |
| `finish_hosted_video(id, duration, trim_start, trim_end, recorded_at)`                                     | teaches it                                     | Students see the video from now on. A recording goes into the chosen module.                                  | LMS       |
| `trim_hosted_video`, `remove_hosted_video`, `set_recording_module`                                         | teaches it                                     | Removing returns the id at the host, where the web server deletes the file.                                   | LMS       |
| `publish_exam(exam_id)`                                                                                    | `exams.manage`                                 | Checks completeness and locks questions.                                                                      | M8        |
| `start_exam_attempt(exam_id)`                                                                              | `exams.attempt`                                | Checks window, batch and attempts. Resumes an open attempt.                                                   | M8        |
| `get_attempt_paper(attempt_id)`                                                                            | `exams.attempt`                                | Returns questions and options without keys, plus the server time and deadline.                                | M8        |
| `save_exam_answer(attempt_id, exam_question_id, selected_option_ids, text)`                                | `exams.attempt`                                | Refuses after the deadline.                                                                                   | M8        |
| `submit_exam_attempt(attempt_id)`                                                                          | `exams.attempt`                                | Closes the attempt and scores objective answers. A repeat call is harmless.                                   | M8        |
| `evaluate_answer(answer_id, marks, feedback)`                                                              | `exams.evaluate`                               | Marks stay within the question's maximum.                                                                     | M8        |
| `publish_results(exam_id)`                                                                                 | `results.publish`                              | Refuses while an answer is unmarked. Notifies students and parents.                                           | M8        |

Addresses of the web server for the website and the app. The app sends its access token as `Authorization: Bearer`:

- `GET /api/videos/{id}`: `state` (`ready`, `preparing`, `failed`), a signed `url` with `expires`, `duration`, `trimStart`, `trimEnd`.
- `POST /api/live-classes/{id}` with `{ what: "enter" }` gives the pass for the video server. `end`, and `speak`, `listen`,
  `remove` or `readmit` with a `student`, are for the people who run the class. Cookies are ignored here.

Also available:

- Setup and people: `get_my_context`, `prepare_invitation`, `save_staff`, `set_current_year`, `enroll_student`,
  `move_application`, `verify_student_document`, `find_enquiry_matches`.
- Timetable: `copy_timetable`, `list_timetable`, `list_attendance_classes`, `list_my_classes`.
- Fees: `issue_batch_invoices`, `cancel_invoice`, `set_fee_structure_status`, `get_fee_totals`.
- Learning and exams: `list_handed_in` (families: whether work was handed in), `set_lesson_done`, `batch_progress`, `lesson_participation`, `save_question`, `archive_question`, `extend_exam`,
  `cancel_exam`, `reopen_results`, `get_attempt_review`.
- Communication: `publish_announcement`, `withdraw_announcement`.
- Reports: `report_enquiries`, `report_attendance`, `report_attendance_days`, `report_attendance_entries`,
  `report_enrollments`, `report_collections`, `report_payments`, `report_performance`, `report_dues`,
  `report_exams`. They run as the caller, so RLS limits their rows.

Reads use tables and `security_invoker` views under RLS. Reports use functions that aggregate in the database.

## Scheduled jobs

| Job                    | Runs             | Does                                                                     | Milestone |
| ---------------------- | ---------------- | ------------------------------------------------------------------------ | --------- |
| Close expired attempts | Every minute     | Submits attempts past their deadline. Late saves are refused either way. | M8        |
| Fee reminders          | Daily, 03:30 UTC | Creates notifications for upcoming and overdue dues, once per rule       | M9        |
| Lesson notices         | Every 15 minutes | Tells students about lessons that opened, once for each lesson and batch | LMS       |
| Assignment reminders   | Every hour       | Reminds families of missing work in the last 24 hours, once              | LMS       |
| Old notifications      | Daily            | Deletes notifications older than 180 days                                | M9        |

## Edge Functions

| Function      | Does                                                                                      | Milestone |
| ------------- | ----------------------------------------------------------------------------------------- | --------- |
| `invite-user` | Checks `users.manage`, then invites through the Auth admin API and creates the membership | M2        |

## Storage

All buckets are private. Files open through links that expire after a few minutes.

| Bucket              | Path                                                       | Read                                    |
| ------------------- | ---------------------------------------------------------- | --------------------------------------- |
| `institute-assets`  | `{institute_id}/logo/{file_id}`                            | Members of the institute                |
| `student-documents` | `{institute_id}/{student_id}/{document_id}`                | `student_documents.read`                |
| `learning`          | `{institute_id}/{lesson_id}/{resource_id}`                 | Assigned teachers and enrolled students |
| `submissions`       | `{institute_id}/{assignment_id}/{enrollment_id}/{file_id}` | The student and assigned teachers       |

The browser uploads straight to Storage under these policies, so files do not pass through the web server. File names are
generated. The original name is kept in the database only.
