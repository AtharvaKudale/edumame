# Changelog

## Android 0.4.0

The redesign, for Android and the shared code of iOS. The website does not need an update for it.

- Every home screen starts with "To do now". Teachers see classes without attendance and requests for leave, the office sees what
  waits on the website.
- The page "More" has groups, and every entry says what it is for.
- "How it works" shows the steps of each task.
- The colors and the names of the website. States have an icon and a word.

## Android 0.3.3

Corrections after a review of the whole app. It also works with a server that does not have migration `20270101100000` yet.

- When the time of an exam ends while a question such as "Hand in your exam?" is open, the exam screen closes as it should.
- A parent sees only the exams of the chosen child in the planner. Attempts are shown only to the student who made them.
- Returned work shows as returned, and no longer counts as work to mark.
- Results and badges show the day at the institute, also between midnight and 05:30 in India.
- After a transfer, attendance of earlier days asks for the students of that day.
- A live class starts also when its earlier chat messages cannot be loaded.
- Topics and tickets with more than 500 replies show the newest.

## Android 0.3.2

- Live classes for 200 students. The app spreads its reads like the website, draws at most four times a second when many things
  happen at once, and builds only the visible part of the list of people. New votes for a question reach the other students
  within 20 seconds.

## Android 0.3.1

- Live classes run smoothly in the app. A fault in the video library (livekit_client 2.16.0) showed one picture in about three
  seconds. The app now uses a separate connection for what it receives, which avoids the fault.

## 0.10.0, released 2027-01-02

Redesign, so that a new person finds the way. The database, the addresses and the rules did not change. See
[REDESIGN_NOTES.md](../REDESIGN_NOTES.md).

- A short menu with the daily pages of each role. All other pages are in groups under "More". Phones have a bar with the four
  most used pages.
- The home page of every role starts with "To do now": what waits, with one button for each.
- Help shows the steps of each task of the role, in order. Every page of the menu says in one sentence what it is for.
- Search with Ctrl+K for pages and tasks. Staff also find students, enquiries, applications and invoices that they may see.
- Quick view of a student in the list: contacts, guardians and fees to pay.
- An exam in progress shows no menu. It has an overview of the questions and marks to check again.
- Tables are cards on a phone. New colors, larger buttons and fields, and icons for every state.
- Plainer names, such as "Lessons", "Exams" and "Bank and cash check".

## 0.9.0, 2 January 2027

Onboarding of new people. It needs migration `20270102100000_onboarding.sql`:

- A public page `/join/{institute}` where a new student, parent, teacher or other staff member asks to join. It is closed until
  an administrator opens it under "Institute settings".
- After sending, the person gets a private page that shows if the request waits, is accepted or is rejected, and why.
- "Requests to join" in the menu of administrators and admission staff, with a notification for each new request. Requests for
  work at the institute go to administrators only.
- An administrator admits a student in one step: admission, student, guardian, batch and invitations. Admission staff create an
  application, which an administrator still approves.
- A parent is linked to a student that the office chooses. Staff get the roles that the administrator chooses.
- After choosing a password, a new person sees a welcome page with the first steps for the role. The dashboard reminds them of it
  until they finish it.
- The message after saving a form also shows when the form is no longer on the page, such as after a decision.

## 0.8.1, 2 January 2027

- Shared screens and the whiteboard no longer stop on a weak upload. They are sent as VP9. At 1 Mbps
  a moving screen went from 1.5 to 14.8 pictures a second in a measurement, still in full size.
- The classroom says when the internet of the teacher or the student is weak.
- Shared screens, the whiteboard and the camera go up to 45 pictures a second. In a measurement a moving full size screen arrived
  with 45, and the voice waited 30 ms as before. The voice goes first on a weak upload. Firefox and Safari send screens with 15,
  and most cameras give 30.
- Live classes for 200 students. After a change that the whole class hears of, the reads spread over up to 3 seconds, because 200
  at one moment kept a small database busy for up to 6 seconds. New votes for a question reach the other students within 20
  seconds. The page of the teacher draws only the people who changed.
- On an iPhone the video of a class or lesson fills the page, with the name of the viewer. The screen of a phone stays on in a
  live class.

Corrections after a review of the whole website and database. They need migration `20270101100000_bug_fixes.sql`:

- The enquiry report counts admitted students. It always said 0.
- A list page past the end, such as the last page after its records were deleted, is empty and leads to the first page. It
  showed "Something went wrong". A date that does not exist, such as 31 February, falls back to today.
- "Class outside the timetable" asks for a class. Without one it opened "Page not found".
- Results, badges, applications, documents and other records show the day at the institute. Between midnight and 05:30 in
  India they showed the day before.
- After a transfer, attendance of earlier days stays with the old batch. The new batch no longer asks for those days.
- Undo in pen marking takes back the last change. It deleted another mark after erasing, and marks that were saved before.
- Scans with many pages are read page by page, so the browser does not run out of memory.
- Editing a record keeps a course, subject, branch or person that is no longer offered. Saving another field removed it.
- The planner of a parent shows each child only its own exams.
- The marking page numbers the questions as the students see them.
- Live classes with an uploaded recording say "recorded". Deleting a recording hides the empty lesson that it leaves.
- Attendance from live classes suggests nothing for a student who missed one of two classes on a day.
- The teacher's dashboard counts all work to mark, also above 1,000 pieces. Topics and tickets with more than 500 replies
  show the newest.
- The whiteboard comes back when the teacher closes the window for choosing a screen.
- When handing in an exam fails at the end of the time, it tries again every 5 seconds with one message.
- A row of a published timetable, fee structure or exam can no longer be moved out of it.
- Attendance that lists a student twice, a discount without an amount and staff without a status give a clear message.

## 0.8.0, 31 December 2026

- Practice questions in lessons. The teacher writes them with one or more right options and an explanation. The student sees
  the right answers after each try, as often as they like. They never count as marks.
- A student's learning page shows each subject with its progress and the next lesson. Lessons link to the previous and the
  next one.
- A lesson can open at a chosen time. Students get one notice for all new lessons of a module, within 15 minutes.
- Teachers and administrators see for each lesson who finished it, and the best practice result.
- A teacher returns handed in work with a comment. The student hands in a new version, also after the due date, and it is
  late only if the first version was.
- One reminder in the last day before the due date, to students without work and their parents.
- Live classes have polls, quick quizzes with a timer and a leaderboard, a queue of raised hands, and questions that students
  vote for. The chat is kept, and someone who joins late sees the earlier messages.
- EduMame logs when each student was in a live class and how long the class was in front. The teacher sees it, downloads it,
  and finds the attendance sheet filled in, to check and submit.
- A whiteboard in live classes with several pages, on which a teacher also writes over a PDF or picture. A student who may speak
  can draw on it. Shared screens are sharper, for code and small text.
- The name and email of the viewer move over every video and live class, also in full screen.
- Videos on Bunny Stream: recordings of live classes upload by themselves, lose the silence at both ends and become a lesson in
  the module that the teacher chose, with the chat beside them. Teachers also upload long videos into lessons. They play in
  360p to 720p, whichever fits the connection, from links that expire. New packages: `hls.js` and `tus-js-client`.
- Addresses for the Android app: `/api/live-classes/{id}` and `/api/videos/{id}`.
- Migrations `20261230100000_lesson_tools.sql`, `20261230110000_live_toolkit.sql` and `20261231100000_hosted_videos.sql`.

## Android 0.3.0 (unreleased)

- Live classes open inside the app: camera and microphone when the teacher allows it, polls, quizzes, questions, chat and
  raised hands. Teachers teach and lead polls from the phone. Screen sharing, the whiteboard and recording stay on the website.
- Lesson videos and recordings from Bunny Stream, in the size that fits the connection, with the chat and a full screen view.
- Students save these videos for the time without a connection. They are encrypted and play only in the app.
- Screenshots and screen recordings are blocked. The name and email of the viewer move over every video.
- Practice questions, and work that a teacher returned.
- It needs website version 0.8.0. New packages: `livekit_client`, `http`, `cryptography`, `flutter_secure_storage` and
  `path_provider`.

## Android 0.2.0 (unreleased)

- The app fits website version 0.7.0. Exams with timed sections, pictures in questions, and a photo or PDF as an answer
  work. An exam on paper can no longer be started in the app.
- Branch managers, receptionists and librarians can use the app. Version 0.1.0 gave them no access.
- New for students and parents: live classes, study planner, ID card with QR code, leave applications, leaderboard and
  badges, current affairs, progress by topic, rank and percentile. Students also have doubts and discussions.
- New for teachers: live classes, doubts and discussions, decisions about leave, leaderboard and current affairs.
- Parents can open assignments and exams in the app. They see whether work was handed in, not the work or its marks.
- Approved leave is preselected as excused when a teacher takes attendance.
- Helpdesk for everyone.
- A live class opens in the browser of the phone. A page that the app does not have offers a button to the website.
- New packages: `qr_flutter` (draws the QR code) and `image_picker` (takes a photo with the camera app).

## Android 0.1.0 (unreleased)

- Flutter app for students, parents and teachers, on the same Supabase project as the website.
- Students: timetable, attendance, lessons with videos, assignments, exams, results, fees and notices.
- Parents: attendance, fees, results, timetable and notices of linked children.
- Teachers: classes, attendance with corrections, assignments with marking, timetable and lessons.
- Office roles: calendar, notices and notifications. Their other work stays on the website.

## 0.7.0, 29 December 2026

- Videos in lessons continue where the student stopped, and the dashboard lists unfinished ones. Students add private notes
  and bookmarks at a time in the video. It works for uploads, YouTube and Vimeo. Migration `20261228290000_video_tools.sql`.
- Live classes inside EduMame, without another site. A teacher schedules a class and teaches with camera, microphone and
  shared screen. Students join from 10 minutes before the start until the end, write in the chat, raise a hand, and speak
  when the teacher allows it. The teacher can remove a student, record the class into a file and end it for everyone.
  Joins are recorded. Migration `20261228300000_live_classes.sql`. It needs a LiveKit video server, see
  [DEPLOYMENT.md](DEPLOYMENT.md). New packages: `livekit-client` and `livekit-server-sdk`.
- Doubts between a student and the teachers of the subject, discussions for a batch, and hiding of posts. A post can carry a
  photo or PDF. An administrator gives a student a mentor, who writes private or shared notes.
  Migration `20261228310000_discussions.sql`.
- Question import from Excel, Word, PDF, CSV and text files with a preview, difficulty levels, pictures in questions,
  automatic choice of questions, a different order for each student, and sections with their own time. The file is read
  in the browser and nothing is stored before the teacher confirms. Migration `20261228320000_exam_tools.sql`. New
  packages: `fflate` (opens Office files) and `pdfjs-dist` (reads PDF files).
- Exams on paper: printed question paper, answer key and answer sheets with a code for each student. Photos or scans of
  the filled sheets are read in the browser, and the teacher checks them before they count.
- Photos of handwritten answers in exams, and marking with a pen on them and on handed in assignments. The student sees
  the pen marks once the marks are published. Migration `20261228330000_paper_exams.sql`.
- Rank, rank in the batch and percentile in published results, a progress page with the topics to work on for each student,
  and an analysis of each question for teachers.
- Badges for a place among the first three, full marks, attendance and work on time, and a monthly leaderboard for each
  batch. Families see the first ten with their points, and an administrator can hide it in the settings.
- A study planner for students, which parents can read, and current affairs written by teachers.
  Migration `20261228340000_progress.sql`.
- Helpdesk: students, parents and staff open tickets, and an administrator or the reception answers, assigns and solves
  them. Notes for the office stay in the office. Migration `20261228350000_helpdesk.sql`.

## 0.6.0 (unreleased)

### Added

- Student ID cards with a QR code: issued for a student or a batch, printed, shown on the phone, and blocked when lost.
- Certificates with a number and an editable first draft. An issued certificate can be printed or revoked, not edited.
- Leave applications by students and parents, decided by the teacher or an administrator. Approved leave is preselected as
  excused when attendance is taken.
- QR attendance: on the attendance sheet, a teacher scans ID cards with the camera or a USB reader. Each scan ticks
  Present, and the teacher still submits the sheet. Blocked and expired cards are refused.
- GPS check-in: an administrator sets a place and a distance, and a student near it presses "I am here". The teacher
  sees the time on the attendance sheet. Only the distance is stored. It is off until a place is added.
- Staff attendance by day with a monthly summary, and leave applications of staff. With more than one administrator,
  nobody decides about their own leave. Migration `20261228250000_staff_attendance.sql`.
- Roles branch manager, receptionist and librarian. A branch manager reads the students, attendance, fees and staff of the
  own branch and decides about student leave there. Migration `20261228260000_more_roles.sql`.
- Payroll: pay terms with a monthly salary, a rate for each lecture, or both. Monthly payslips use staff attendance, unpaid
  leave and submitted classes. PF, tax and extras are typed in. An administrator approves, and the payment is recorded.
  EduMame does not send money. Migration `20261228270000_payroll.sql`.
- Recruitment: job openings, applicants with a stage, interview time and notes, and private resumes. Only administrators
  see it. Migration `20261228280000_recruitment.sql`.
- Families can see the student's photo, because it is on the card. Other documents stay closed to them.
- Migrations `20261228220000_student_services.sql`, `20261228230000_card_scan.sql` and
  `20261228240000_check_in.sql`, and the packages `uqr` (draws QR
  codes) and `jsqr` (reads them).

### Changed

- The `Permissions-Policy` header lets our own pages ask for the camera and the location. Other sites in a frame still cannot.

## 0.5.0 (unreleased)

### Added

- Branches and departments. Batches and staff have a branch, and courses and staff have a department. Filters in the
  batch and staff lists, and a report by branch. They describe the institute and do not limit access.
- Reconciliation for administrators and accountants: import of a bank statement as CSV, automatic matching by amount, date
  and reference, matching by hand with one or several payments, and a daily cash count.
- Permission `payments.reconcile`.
- Migrations `20261228200000_branches.sql` and `20261228210000_reconciliation.sql`.

## 0.4.0 (unreleased)

### Added

- "My profile" for every role, opened from the account menu: own details and a password change that asks for the current
  password and signs out other devices. Staff can edit their name and phone number.
- The days on which fee reminders go out, under Institute settings.
- Search in the staff and exam lists, a subject filter for exams, and phone numbers in the staff list.
- Migration `20261228190000_fee_reminder_days.sql`.

## 0.3.1 (2026-12-28)

### Fixed

- Parents can open the assignments and exams they get notices about. They see dates, instructions, attached files and
  whether work was handed in. Questions, answers, the work itself, marks and feedback on assignments stay hidden.
- The parent dashboard lists assignments to hand in and coming exams.
- Migration `20261228180000_parent_view.sql`.

## 0.3.0 (2026-12-28)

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
