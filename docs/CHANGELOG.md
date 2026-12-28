# Changelog

<<<<<<< HEAD
## Android 0.1.0 (unreleased)

- Flutter app for students, parents and teachers, on the same Supabase project as the website.
- Students: timetable, attendance, lessons with videos, assignments, exams, results, fees and notices.
- Parents: attendance, fees, results, timetable and notices of linked children.
- Teachers: classes, attendance with corrections, assignments with marking, timetable and lessons.
- Office roles: calendar, notices and notifications. Their other work stays on the website.

## 0.3.0 (2026-12-28)
=======
## 0.3.1 (2026-12-28)

### Fixed

- Parents can open the assignments and exams they get notices about. They see dates, instructions, attached files and
  whether work was handed in. Questions, answers, the work itself, marks and feedback on assignments stay hidden.
- The parent dashboard lists assignments to hand in and coming exams.
- Migration `20261228180000_parent_view.sql`.

## 0.3.0 (unreleased)
>>>>>>> main

Completes the web features of the specification.

### Added

- The institute's name and logo in every portal and on printed documents.
- Follow-ups due on the admission dashboard.
- Files attached to assignments.
- A player in the lesson for uploaded videos and for YouTube and Vimeo.
- Reports: enrollments, attendance history, payments and student performance.
- Report filters by student, subject and course, and a print version of every report that can be saved as PDF.
- Migration `20261228170000_complete_web.sql`.

## 0.2.0 (2026-12-28)

Milestones 2 to 10.

### Added

- Sign-in, invitations, password recovery, roles, staff, institute settings and audit log.
- Academic years, terms, courses, subjects, batches and teacher allocation.
- Enquiries, applications, conversion, students, guardians, documents and enrollment history.
- Timetable, calendar, attendance and corrections.
- Fee structures, invoices, payments, receipts, discounts and reminders.
- Learning content, assignments, marking and progress.
- Question banks, timed exams with autosave, marking, results and printed result sheets.
- Dashboards for each role, announcements and live notifications.
- Reports with charts and CSV download.
- Ten migrations with Row-Level Security, database tests, accessibility tests and a speed test with bulk data.

### Fixed

- Student and parent queries ran access checks once per row.
- Vercel builds failed, because the project was not set to Next.js.

## 0.1.0 (2026-12-28)

Milestones 0 and 1.

### Added

- Planning documents: requirements, architecture, schema, diagrams, permission matrix, feature matrix, roadmap.
- Next.js project with strict TypeScript, Tailwind CSS, shadcn/ui, TanStack Query and Zod.
- Supabase clients for browser, server and proxy. Local Supabase configuration, without migrations.
- Permission catalogue for six roles, which also generates the matrix document.
- Portal frame: collapsible sidebar, role-based menu, breadcrumbs, account menu, notification panel, light and dark mode.
- Shared table, paging, empty, loading, error and confirmation components.
- Private-by-default routing, Content Security Policy and security headers.
- Unit and end-to-end tests, and a GitHub Actions workflow.
