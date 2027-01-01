# Entity relationship diagrams

Status: proposed. Columns and constraints are in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md). Every table except
`profiles`, `roles`, `permissions` and `role_permissions` also belongs to one institute; that line is left out below to
keep the diagrams readable. `number_sequences` has no other relationship, so it is not drawn.

## Identity and institute

```mermaid
erDiagram
  institutes ||--|| institute_settings : has
  institutes ||--o{ institute_memberships : has
  profiles ||--o{ institute_memberships : joins
  institute_memberships ||--o{ membership_roles : holds
  roles ||--o{ membership_roles : "is given by"
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : "is granted by"
  profiles ||--o{ staff_profiles : "works as"
  profiles ||--o{ audit_logs : causes
```

## Academics

```mermaid
erDiagram
  academic_years ||--o{ academic_terms : contains
  academic_years ||--o{ batches : runs
  courses ||--o{ batches : "is taught in"
  courses ||--o{ course_subjects : includes
  subjects ||--o{ course_subjects : "is part of"
  batches ||--o{ teacher_assignments : needs
  subjects ||--o{ teacher_assignments : covers
  staff_profiles ||--o{ teacher_assignments : receives
  batches ||--o{ timetables : follows
  timetables ||--o{ timetable_entries : contains
  subjects ||--o{ timetable_entries : fills
  staff_profiles ||--o{ timetable_entries : teaches
  academic_years ||--o{ academic_events : schedules
```

## Admissions and students

```mermaid
erDiagram
  courses ||--o{ enquiries : interests
  enquiries ||--o{ enquiry_followups : has
  enquiries |o--o| admission_applications : "leads to"
  join_requests |o--o| admission_applications : "leads to"
  courses ||--o{ admission_applications : receives
  admission_applications |o--o| students : "converts to"
  students ||--o{ student_guardians : has
  guardians ||--o{ student_guardians : "cares for"
  students ||--o{ student_documents : owns
  students ||--o{ enrollments : has
  batches ||--o{ enrollments : holds
  enrollments ||--o{ enrollment_history : records
  profiles |o--o| students : "signs in as"
  profiles |o--o| guardians : "signs in as"
```

## Attendance

```mermaid
erDiagram
  batches ||--o{ attendance_sessions : has
  timetable_entries |o--o{ attendance_sessions : schedules
  attendance_sessions ||--o{ attendance_records : contains
  enrollments ||--o{ attendance_records : receives
  attendance_records ||--o{ attendance_corrections : "is corrected by"
```

## Finance

```mermaid
erDiagram
  courses ||--o{ fee_structures : prices
  fee_structures ||--o{ fee_structure_items : contains
  fee_structures ||--o{ fee_structure_terms : "is split into"
  enrollments ||--o{ student_invoices : owes
  fee_structures ||--o{ student_invoices : "is billed by"
  student_invoices ||--o{ invoice_items : lists
  student_invoices ||--o{ fee_installments : "is due in"
  student_invoices ||--o{ payments : receives
  payments ||--|| receipts : issues
  student_invoices ||--o{ fee_adjustments : "is adjusted by"
```

## Learning

```mermaid
erDiagram
  courses ||--o{ learning_modules : contains
  subjects ||--o{ learning_modules : covers
  learning_modules ||--o{ module_batches : "is published to"
  batches ||--o{ module_batches : receives
  learning_modules ||--o{ lessons : contains
  lessons ||--o{ learning_resources : has
  assignments ||--o{ assignment_attachments : has
  lessons ||--o{ learning_progress : tracks
  lessons ||--o{ lesson_questions : practises
  lesson_questions ||--|| lesson_question_keys : "is answered by"
  lessons ||--o{ lesson_quiz_results : scores
  live_classes |o--o{ hosted_videos : records
  lessons |o--o{ hosted_videos : holds
  hosted_videos |o--o{ learning_resources : plays
  learning_modules |o--o{ live_classes : receives
  live_classes ||--o{ live_class_joins : admits
  live_class_joins ||--o{ live_class_stays : logs
  live_classes ||--o{ live_class_messages : keeps
  live_classes ||--o{ live_class_polls : asks
  live_class_polls ||--o{ live_class_votes : counts
  live_classes ||--o{ live_class_questions : collects
  live_class_questions ||--o{ live_class_question_votes : ranks
  assignment_submissions ||--o| assignment_returns : "comes back with"
  enrollments ||--o{ learning_progress : makes
  batches ||--o{ assignments : receives
  assignments ||--o{ assignment_submissions : collects
  enrollments ||--o{ assignment_submissions : submits
  assignment_submissions ||--o| assignment_evaluations : "is marked by"
```

## Examinations

```mermaid
erDiagram
  subjects ||--o{ question_banks : has
  question_banks ||--o{ questions : contains
  questions ||--o{ question_options : offers
  questions ||--|| question_answer_keys : "is answered by"
  exams ||--o{ exam_questions : contains
  questions ||--o{ exam_questions : "is used in"
  exams ||--o{ exam_batches : "is open to"
  batches ||--o{ exam_batches : takes
  exams ||--o{ exam_attempts : has
  enrollments ||--o{ exam_attempts : makes
  exam_attempts ||--o{ exam_answers : contains
  exam_questions ||--o{ exam_answers : "is answered in"
  exam_answers ||--o| exam_evaluations : "is marked by"
  exams ||--o{ exam_results : produces
  enrollments ||--o{ exam_results : earns
  exam_attempts ||--o| exam_results : counts
```

## Communication

```mermaid
erDiagram
  profiles ||--o{ announcements : writes
  announcements ||--o{ announcement_batches : "is shown to"
  roles |o--o{ announcement_batches : targets
  batches |o--o{ announcement_batches : targets
  profiles ||--o{ notifications : receives
  profiles ||--o{ notification_preferences : sets
```
