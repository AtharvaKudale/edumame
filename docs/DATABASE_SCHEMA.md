# Database schema

The migrations in `supabase/migrations` are the exact definition. This document explains the design. Relationships are
drawn in [ERD.md](ERD.md).

## Conventions

- **Keys.** `id uuid primary key default gen_random_uuid()`, unless a table says otherwise.
- **Tenant.** Every tenant-owned table has `institute_id uuid not null`. Parents have `unique (institute_id, id)`, and
  children reference `(institute_id, parent_id)`. A row can therefore never point at another institute's row, even if
  a policy or function has a bug.
- **Timestamps.** `created_at` and `updated_at timestamptz not null default now()`; a trigger maintains `updated_at`.
  Institute-local dates (attendance, due dates) are `date`, resolved with the institute's time zone.
- **Actors.** `created_by`, `approved_by` and similar columns reference `profiles(id)`.
- **Money.** `numeric(12,2)` with check constraints. Never a float. One currency per institute.
- **Status columns.** `text` with a check constraint, which is easier to extend by migration than an enum type.
- **Indexes.** Every foreign key and every column used in an RLS policy is indexed, with `institute_id` first.
- **Exposure.** RLS is enabled in the migration that creates the table. Grants are explicit, because
  `auto_expose_new_tables` is off. `anon` receives no grants.

The tables below list the columns that matter to the design. `id`, `institute_id` and timestamps are implied unless a
note says otherwise.

## Identity and institute

| Table                   | Key columns                                                                              | Constraints and notes                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `institutes`            | name, slug, status                                                                       | Tenant root, so no `institute_id`. Unique slug.                                       |
| `institute_settings`    | institute_id (PK), contact fields, logo_path, time_zone, currency, attendance_edit_hours | One row per institute.                                                                |
| `profiles`              | id (PK, FK `auth.users`), full_name, phone, avatar_path                                  | A person, not a tenant record, so no `institute_id`. Passwords stay in Supabase Auth. |
| `institute_memberships` | user_id, status (invited, active, disabled)                                              | Unique (institute_id, user_id). Disabling it removes all access at once.              |
| `roles`                 | key (PK), name                                                                           | Six global system roles, seeded by migration.                                         |
| `permissions`           | key (PK), description                                                                    | Seeded from `src/lib/permissions/catalogue.ts`.                                       |
| `role_permissions`      | role_key, permission_key, scope                                                          | PK (role_key, permission_key). Scope is institute, assigned, own or linked.           |
| `membership_roles` †    | membership_id, role_key, granted_by                                                      | PK (membership_id, role_key). Lets one person be both teacher and parent.             |
| `staff_profiles`        | user_id, employee_no, designation, joined_on, left_on, employment_status                 | Unique (institute_id, employee_no) and (institute_id, user_id).                       |

`branches` and `departments` hold a code, a name and `archived_at`. `batches.branch_id`, `staff_profiles.branch_id`,
`staff_profiles.department_id` and `courses.department_id` point to them and may be empty.

## Academic management

| Table                 | Key columns                                                                    | Constraints and notes                                                                                         |
| --------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `academic_years`      | name, starts_on, ends_on, is_current                                           | Exclusion constraint stops overlapping years. Partial unique index allows one current year.                   |
| `academic_terms`      | academic_year_id, name, starts_on, ends_on                                     | No overlap within a year.                                                                                     |
| `courses`             | code, name, description, archived_at                                           | Unique (institute_id, code).                                                                                  |
| `subjects`            | code, name, archived_at                                                        | Unique (institute_id, code).                                                                                  |
| `course_subjects`     | course_id, subject_id, is_optional, position                                   | Unique (course_id, subject_id).                                                                               |
| `batches`             | course_id, academic_year_id, name, capacity, status                            | Unique (academic_year_id, course_id, name). Capacity is above 0.                                              |
| `teacher_assignments` | staff_id, batch_id, subject_id, starts_on, ends_on                             | Basis of the "assigned" scope. The subject must belong to the batch's course.                                 |
| `timetables`          | batch_id, effective_from, effective_to, status (draft, published)              | Published ranges of a batch cannot overlap.                                                                   |
| `timetable_entries` † | timetable_id, weekday, starts_at, ends_at, subject_id, staff_id, room          | Overlap inside a batch is a constraint. Teacher and room clashes are checked when the timetable is published. |
| `academic_events`     | title, kind (holiday, exam, event), starts_on, ends_on, audience, published_at | Holidays suppress expected attendance.                                                                        |

## Admissions and students

| Table                    | Key columns                                                                                                                 | Constraints and notes                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `join_requests`          | kind, status, full_name, contact details, details by kind, application_id, student_id, token                                | Written by functions only. Staff cannot read the token. Requests for work need `users.manage`.             |
| `enquiries`              | prospect_name, phone, email, course_id, source, status, owner_id                                                            | Index on normalised phone for duplicate warnings.                                                          |
| `enquiry_followups`      | enquiry_id, channel, notes, outcome, next_follow_up_on, completed_at                                                        | Append-only history. Partial index on pending follow-ups.                                                  |
| `admission_applications` | enquiry_id (nullable), applicant details, course_id, academic_year_id, status, decided_by, decided_at, converted_student_id | Unique `converted_student_id`. Only an approved application converts.                                      |
| `students`               | admission_no, user_id (nullable), full_name, date_of_birth, contact fields, status                                          | Unique (institute_id, admission_no) and (institute_id, user_id). The profile exists before any login does. |
| `guardians`              | user_id (nullable), full_name, phone, email                                                                                 | Unique (institute_id, user_id).                                                                            |
| `student_guardians`      | student_id, guardian_id, relationship, is_primary, has_portal_access                                                        | Unique (student_id, guardian_id). Basis of the "linked" scope.                                             |
| `enrollments`            | student_id, batch_id, status (active, completed, withdrawn), enrolled_on, ended_on                                          | Partial unique index: one active enrollment per student and batch. Course and year come from the batch.    |
| `enrollment_history`     | enrollment_id, from_batch_id, to_batch_id, from_status, to_status, reason, changed_by                                       | Append-only, written by the function that makes the change.                                                |
| `student_documents`      | student_id, kind, storage_path, mime_type, size_bytes, verified_by, archived_at                                             | File in a private bucket. Unique storage_path.                                                             |

Student and staff services:

| Table                  | Main columns                                                   | Rules                                                                              |
| ---------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `student_cards`        | student_id, token, valid_until, revoked_at                     | One working card for each student. The QR code holds only the random token.        |
| `certificates`         | certificate_no, student_id, kind, title, body                  | Never edited. Revoking needs a reason.                                             |
| `leave_requests`       | student_id, starts_on, ends_on, reason, status                 | Open or approved requests of a student do not overlap. Only functions change them. |
| `check_in_places`      | name, latitude, longitude, radius_m                            | Only administrators set them.                                                      |
| `student_check_ins`    | student_id, place_id, held_on, distance_m                      | One a day, written only by `check_in`.                                             |
| `staff_attendance`     | staff_id, held_on, status, remarks                             | One row for each person and day. Only administrators write it.                     |
| `staff_leave_requests` | staff_id, kind, starts_on, ends_on, status                     | Open or approved requests of a person do not overlap.                              |
| `pay_terms`            | staff_id, effective_from, monthly_salary, lecture_rate         | Start on the first of a month and apply to whole months.                           |
| `payslips`             | staff_id, month, salary_pay, lecture_count, net_pay, status    | One a month. Only a draft changes. Net pay is never negative.                      |
| `job_openings`         | title, positions, closes_on, status                            | Only administrators.                                                               |
| `job_applicants`       | opening_id, full_name, phone, stage, interview_at, resume_path | Resumes are in the private bucket `recruitment`.                                   |

## Attendance

| Table                    | Key columns                                                                                  | Constraints and notes                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `attendance_sessions`    | batch_id, subject_id, timetable_entry_id (nullable), held_on, taken_by, status, submitted_at | Unique (batch_id, held_on, timetable_entry_id) with `nulls not distinct`, which also covers daily attendance. |
| `attendance_records`     | session_id, enrollment_id, status (present, absent, late, excused), remarks                  | Unique (session_id, enrollment_id).                                                                           |
| `attendance_corrections` | record_id, from_status, to_status, reason, corrected_by                                      | Append-only. Reason is required.                                                                              |

## Finance

| Table                   | Key columns                                                                                                             | Constraints and notes                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `fee_structures`        | name, course_id, batch_id (nullable), academic_year_id, status                                                          | Locked once an invoice uses it. Changes go into a new version.                                                                          |
| `fee_structure_items`   | fee_structure_id, name, amount                                                                                          | Amount is 0 or more.                                                                                                                    |
| `fee_structure_terms` † | fee_structure_id, position, due_offset_days or due_on, amount                                                           | Installment plan. The terms must add up to the items.                                                                                   |
| `student_invoices`      | invoice_no, enrollment_id, fee_structure_id, issued_on, total_amount, status (draft, issued, cancelled)                 | Unique (institute_id, invoice_no). Paid and overdue are calculated, not stored.                                                         |
| `invoice_items`         | invoice_id, name, amount                                                                                                | Copied from the structure, so later edits do not alter history.                                                                         |
| `fee_installments`      | invoice_id, position, due_on, amount                                                                                    | Unique (invoice_id, position). Add up to the invoice total.                                                                             |
| `payments`              | invoice_id, amount, method, reference_no, paid_on, status (recorded, voided), idempotency_key, recorded_by, void_reason | Amount above 0. Unique (institute_id, idempotency_key). Partial unique (institute_id, method, reference_no) for recorded non-cash rows. |
| `receipts`              | receipt_no, payment_id, issued_at, snapshot jsonb                                                                       | One per payment. Snapshot keeps the printed content unchanged.                                                                          |
| `fee_adjustments`       | invoice_id, kind, amount, reason, status, requested_by, decided_by                                                      | Check: requester and approver differ. Only approved rows change the balance.                                                            |
| `number_sequences` †    | kind, period, next_value                                                                                                | PK (institute_id, kind, period). Row lock gives numbers without gaps or duplicates.                                                     |

Balance = invoice total − approved adjustments − recorded payments. Payments settle the oldest installment first, so the
paid part of each installment is calculated as well and needs no allocation table. A `security_invoker` view does this,
so a balance can never disagree with the transactions.

Reconciliation:

| Table                  | Main columns                                                   | Rules                                                                                          |
| ---------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `bank_statements`      | account_name, file_name, imported_by                           | One row for each imported file.                                                                |
| `bank_statement_lines` | transacted_on, description, reference_no, amount, status, note | Deposits only. A line that is in two files is stored once. Status is open, matched or ignored. |
| `payment_matches`      | payment_id, line_id                                            | A payment has one deposit. A deposit can hold several payments. Voiding a payment removes it.  |
| `cash_counts`          | counted_on, expected, counted, note                            | One count a day. A difference needs a note.                                                    |

## Learning

| Table                       | Key columns                                                                                                  | Constraints and notes                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `learning_modules`          | course_id, subject_id, title, position, created_by                                                           |                                                                                         |
| `module_batches` †          | module_id, batch_id, published_at                                                                            | PK (module_id, batch_id). Content is published to chosen batches.                       |
| `lessons`                   | module_id, title, body, position, status, available_from                                                     |                                                                                         |
| `learning_resources`        | lesson_id, kind (file, video, link), storage_path or url, mime_type                                          | Check: exactly one of path, url and hosted video. Links must use https.                 |
| `assignment_attachments`    | assignment_id, title, storage_path                                                                           | Read with the assignment; written by its teacher.                                       |
| `assignments`               | batch_id, subject_id, title, instructions, due_at, max_marks, allow_late, published_at                       |                                                                                         |
| `assignment_submissions`    | assignment_id, enrollment_id, body, storage_path, submitted_at, is_late, attempt_no                          | Unique (assignment_id, enrollment_id, attempt_no). The server sets the time.            |
| `assignment_evaluations`    | submission_id, marks, feedback, evaluated_by, published_at                                                   | One per submission. Marks between 0 and the maximum, checked by the function.           |
| `learning_progress`         | lesson_id, enrollment_id, completed_at                                                                       | Unique (lesson_id, enrollment_id).                                                      |
| `lesson_questions`          | lesson_id, position, prompt, options, is_multiple                                                            | Practice only. 2 to 8 options.                                                          |
| `lesson_question_keys`      | question_id, correct, explanation                                                                            | Staff only. A student gets the key from `check_lesson_quiz`.                            |
| `lesson_quiz_results`       | lesson_id, enrollment_id, attempts, best_percent, last_percent                                               | One row per student and lesson, written by the function.                                |
| `assignment_returns`        | submission_id, comment, returned_by, returned_at                                                             | At most one per version.                                                                |
| `app.lesson_notices`        | lesson_id, batch_id                                                                                          | Which lessons a batch was told about. Used by the job only.                             |
| `video_positions`           | user_id, resource_id, position_seconds, is_finished                                                          | Private to the person.                                                                  |
| `video_notes`               | user_id, resource_id, at_seconds, body                                                                       | Private to the person. A note without text is a bookmark.                               |
| `live_classes`              | batch_id, subject_id, starts_at, ends_at, status, recording_url                                              | `enter_live_class` decides who gets into the classroom, and when.                       |
| `hosted_videos`             | host_id, title, lesson_id or live_class_id, duration_seconds, trim_start, trim_end, recorded_at, uploaded_at | A video at the video host. Seen by whoever may open the lesson or class, once uploaded. |
| `live_class_joins`          | live_class_id, enrollment_id, joined_at, removed_at, hand_raised_at                                          | First time that the student entered. A removed student stays out.                       |
| `live_class_stays`          | live_class_id, enrollment_id, joined_at, last_seen_at, active_seconds                                        | One row per stay. A gap over 90 seconds starts a new one.                               |
| `live_class_messages`       | live_class_id, enrollment_id, author_name, body                                                              | The chat. No enrollment means the teacher wrote it.                                     |
| `live_class_polls`          | live_class_id, kind, question, options, correct, seconds, closed_at                                          | Staff only. Students read `live_class_board`, without the answer.                       |
| `live_class_votes`          | poll_id, enrollment_id, choice, points                                                                       | One per student and poll.                                                               |
| `live_class_questions`      | live_class_id, enrollment_id, body, answered_at, hidden_at                                                   | Shown in the class with the number of votes.                                            |
| `live_class_question_votes` | question_id, enrollment_id                                                                                   | One per student and question.                                                           |
| `discussion_topics`         | batch_id, subject_id, kind, author_id, status, hidden_at                                                     | A doubt is readable by its author and the teachers of the subject.                      |
| `discussion_replies`        | topic_id, body, author_id, hidden_at                                                                         | Hidden posts stay visible to moderators.                                                |
| `student_mentors`           | student_id, staff_id, ended_at                                                                               | One mentor at a time.                                                                   |
| `mentor_notes`              | student_id, met_on, body, is_shared                                                                          | The family reads shared notes only.                                                     |
| `exam_sections`             | exam_id, title, position, minutes                                                                            | With minutes, the database opens one section after the other.                           |
| `pen_marks`                 | submission_id or answer_id, page, marks                                                                      | Reached through `get_marking` and `save_pen_marks` only.                                |
| `student_badges`            | student_id, kind, period, detail                                                                             | Given by the database only, from results, attendance and submissions.                   |
| `study_tasks`               | student_id, subject_id, title, planned_on, minutes, done_at                                                  | The student writes. The parents read. Staff do not see it.                              |
| `current_affairs`           | title, body, category, happened_on, source_url                                                               | Links must start with https.                                                            |
| `help_tickets`              | ticket_no, category, title, status, priority, author_id, assigned_to                                         | Readable by the author and the office. Written through functions.                       |
| `help_replies`              | ticket_id, body, is_office, is_internal                                                                      | Append only. The author never reads an internal note.                                   |

## Examinations

| Table                    | Key columns                                                                                                             | Constraints and notes                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `question_banks`         | subject_id, name                                                                                                        |                                                                                                             |
| `questions`              | bank_id, kind (single, multiple, true_false, short, long), prompt, topic, default_marks, supersedes_id                  | Locked once a published exam uses it. An edit then creates a new version.                                   |
| `question_options`       | question_id, body, position                                                                                             | Has no correct-answer flag.                                                                                 |
| `question_answer_keys` † | question_id (PK), correct_option_ids, model_answer, explanation                                                         | Separate table, so no student-facing policy or query can leak a key.                                        |
| `exams`                  | subject_id, title, instructions, opens_at, closes_at, duration_minutes, max_attempts, pass_marks, status                | closes_at after opens_at. Locked after publication, except to extend or cancel.                             |
| `exam_questions`         | exam_id, question_id, position, marks, negative_marks                                                                   | Unique (exam_id, question_id).                                                                              |
| `exam_batches`           | exam_id, batch_id                                                                                                       | PK (exam_id, batch_id). Basis of eligibility.                                                               |
| `exam_attempts`          | exam_id, enrollment_id, attempt_no, started_at, expires_at, submitted_at, status                                        | Unique (exam_id, enrollment_id, attempt_no). `expires_at` is the earlier of start + duration and closes_at. |
| `exam_answers`           | attempt_id, exam_question_id, selected_option_ids, answer_text, saved_at                                                | Unique (attempt_id, exam_question_id). Written only through `save_exam_answer`.                             |
| `exam_evaluations`       | answer_id (unique), marks, feedback, is_auto, evaluated_by                                                              |                                                                                                             |
| `exam_results`           | exam_id, enrollment_id, attempt_id, total_marks, max_marks, grade, rank, batch_rank, students, percentile, published_at | Unique (exam_id, enrollment_id). Students and parents see a row only when published_at is set.              |

## Communication and operations

| Table                      | Key columns                                                                      | Constraints and notes                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `announcements`            | title, body, published_at, expires_at, created_by                                |                                                                                                                   |
| `announcement_batches` †   | announcement_id, batch_id                                                        | The roles an announcement addresses are a column of `announcements`. A teacher can address only assigned batches. |
| `notifications`            | user_id, kind, title, body, link, dedupe_key, read_at                            | Unique (user_id, dedupe_key) stops repeated reminders.                                                            |
| `notification_preferences` | user_id, kind, in_app, push                                                      | Unique (institute_id, user_id, kind).                                                                             |
| `audit_logs`               | actor_id, action, entity_type, entity_id, before jsonb, after jsonb, occurred_at | `bigint` identity key. No update or delete grant for anyone. Never holds passwords or tokens.                     |

† Added to the tables listed in the brief:

- `membership_roles` allows several roles per person.
- `timetable_entries` and `fee_structure_terms` hold the repeating lines of their parents.
- `number_sequences` gives safe receipt, invoice and admission numbers.
- `module_batches` and `announcement_batches` record who can see an item.
- `question_answer_keys` keeps answers apart from questions.

## Row-Level Security

Helper functions live in a private schema, `app`, that the API does not expose. Each is `stable`, `security definer`
and has an empty `search_path`. They return the set of ids that the caller may reach:

- `app.granted(permission, scope)`: the institutes where the caller holds the permission.
- `app.scope_batches`, `app.teaching_pairs`: batches and subjects of an assigned teacher.
- `app.family_students`, `app.family_enrollments`, `app.family_batches`: records of the student or the linked child.

Policies compare a column with that set:

```sql
create policy "Read submissions" on public.assignment_submissions for select to authenticated
using (
  institute_id = any ((select app.granted('submissions.read'))::uuid[])
  or enrollment_id = any ((select app.family_enrollments('submissions.read'))::uuid[])
  or ...
);
```

Always write `(select app.fn(...))`. PostgreSQL then runs the helper once per query. Without the `select` it runs once per
row, which took up to 9 seconds with 3,000 students and now takes under 0.1.

Simple master data allows direct insert and update under a policy. Tables that hold money, attempts, admissions,
results, roles or audit entries have no direct write policy. Only the functions in
[API_CONTRACTS.md](API_CONTRACTS.md) write to them.

## Deletion and archiving

- Foreign keys use `on delete restrict`. There are no cascades from business records.
- Master data gets `archived_at` or a status. Archived rows leave pickers but stay in history.
- Payments are voided, invoices cancelled, enrollments ended. None is deleted.
- Unused drafts may be deleted.
- Retention and erasure of personal data is an open decision (Q9 in [DECISIONS.md](DECISIONS.md)).

## Mobile readiness

Every rule sits in the database, so the Flutter apps can call the same tables and functions. Later additions, such as a
`device_tokens` table for push messages, do not change existing tables. `updated_at` on every table supports
incremental sync.
