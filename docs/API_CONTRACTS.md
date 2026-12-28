# API contracts (proposal)

Status: proposed. None of these functions exists yet. They are PostgreSQL functions that web and mobile clients call
through Supabase RPC.

## Rules for every function

- The first step checks the caller's permission in the target institute. The institute is derived from the record, never
  trusted from the client.
- One call is one transaction. A failure leaves nothing behind.
- Rows that decide the outcome are locked before they are read.
- An audit entry is written in the same transaction.
- `execute` is revoked from `public` and `anon` and granted to `authenticated`.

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

| Function                                                                    | Permission             | Result and key rules                                                                                          | Milestone |
| --------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------- | --------- |
| `set_member_roles(membership_id, role_keys)`                                | `users.manage`         | Replaces roles. Refuses to remove the last administrator.                                                     | M2        |
| `set_member_status(membership_id, status)`                                  | `users.manage`         | Enables or disables access, with the same safeguard.                                                          | M2        |
| `decide_application(application_id, decision, reason)`                      | `applications.approve` | Approves or rejects a reviewed application.                                                                   | M4        |
| `convert_application(application_id, batch_id, existing_student_id?)`       | `admissions.convert`   | Creates student, guardian link and enrollment. Returns the same student on a repeat call. Reports lookalikes. | M4        |
| `change_enrollment(enrollment_id, batch_id?, status?, reason)`              | `enrollments.manage`   | Checks capacity and writes history.                                                                           | M4        |
| `publish_timetable(timetable_id)`                                           | `timetable.manage`     | Refuses clashes and lists them.                                                                               | M5        |
| `submit_attendance(batch_id, held_on, timetable_entry_id?, records)`        | `attendance.record`    | Accepts active enrollments of the batch only.                                                                 | M5        |
| `correct_attendance(record_id, status, reason)`                             | `attendance.correct`   | Keeps the old value.                                                                                          | M5        |
| `issue_invoice(enrollment_id, fee_structure_id)`                            | `invoices.manage`      | Copies items and installments and gives a number.                                                             | M6        |
| `record_payment(invoice_id, amount, method, reference_no, paid_on, key)`    | `payments.record`      | Allocates to the oldest dues and issues a receipt. The same key returns the first result.                     | M6        |
| `void_payment(payment_id, reason)`                                          | `payments.void`        | Restores the balance. The receipt stays, marked void.                                                         | M6        |
| `request_adjustment(invoice_id, kind, amount, reason)`                      | `adjustments.request`  | Has no effect on the balance yet.                                                                             | M6        |
| `decide_adjustment(adjustment_id, decision, note)`                          | `adjustments.approve`  | Refuses the person who asked.                                                                                 | M6        |
| `submit_assignment(assignment_id, body, storage_path)`                      | `submissions.create`   | Server time decides if it is late.                                                                            | M7        |
| `evaluate_submission(submission_id, marks, feedback)`                       | `submissions.evaluate` | Marks stay within the maximum.                                                                                | M7        |
| `publish_exam(exam_id)`                                                     | `exams.manage`         | Checks completeness and locks questions.                                                                      | M8        |
| `start_exam_attempt(exam_id)`                                               | `exams.attempt`        | Checks window, batch and attempts. Resumes an open attempt.                                                   | M8        |
| `get_attempt_paper(attempt_id)`                                             | `exams.attempt`        | Returns questions and options without keys, plus the server time and deadline.                                | M8        |
| `save_exam_answer(attempt_id, exam_question_id, selected_option_ids, text)` | `exams.attempt`        | Refuses after the deadline.                                                                                   | M8        |
| `submit_exam_attempt(attempt_id)`                                           | `exams.attempt`        | Closes the attempt and scores objective answers. A repeat call is harmless.                                   | M8        |
| `evaluate_answer(answer_id, marks, feedback)`                               | `exams.evaluate`       | Marks stay within the question's maximum.                                                                     | M8        |
| `publish_results(exam_id)`                                                  | `results.publish`      | Refuses while an answer is unmarked. Notifies students and parents.                                           | M8        |

Reads use tables and `security_invoker` views under RLS. Reports use functions that aggregate in the database.

## Scheduled jobs

| Job                    | Runs           | Does                                                                     | Milestone |
| ---------------------- | -------------- | ------------------------------------------------------------------------ | --------- |
| Close expired attempts | Every minute   | Submits attempts past their deadline. Late saves are refused either way. | M8        |
| Fee reminders          | Daily, morning | Creates notifications for upcoming and overdue dues, once per rule       | M9        |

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

File names are generated. The original name is kept in the database only.
