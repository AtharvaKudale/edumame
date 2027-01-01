# Decisions

## Waiting for the owner

Each question has a default, and Phase 1 is built on these defaults. The owner asked on 28 December 2026 to continue
without questions, so they are not confirmed answers. Q1 is settled: see D10.

| #   | Question                                                                           | Recommended default                                                                                                                                        | Needed for   |
| --- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Q1  | Where do the GitHub repository and the Supabase project live, and in which region? | A private GitHub repository, plus one Supabase project for development in the Mumbai region. Milestone 2 can start on a local Supabase stack without them. | Milestone 2  |
| Q2  | How do students and parents sign in? Many students may have no email address.      | Invitation by email for everyone. A student without an email uses the guardian's access until one is added.                                                | Milestone 4  |
| Q3  | Who approves an admission?                                                         | An administrator approves. Admission staff review before and convert after.                                                                                | Milestone 4  |
| Q4  | Is attendance taken once a day or for each class? Which statuses?                  | For each scheduled class; present, absent, late, excused. Teachers can edit for 24 hours, then an administrator corrects it with a reason.                 | Milestone 5  |
| Q5  | Which discounts exist, and who approves them?                                      | The accountant requests with a reason and an administrator approves. No percentage limits.                                                                 | Milestone 6  |
| Q6  | Who can void a wrong payment, and how are receipts numbered?                       | An administrator voids with a reason. Receipts run in one series per financial year, such as `RCP/2026-27/00001`. Currency is INR.                         | Milestone 6  |
| Q7  | Where are recorded videos kept?                                                    | Unlisted links to a video host at first. Private Supabase Storage costs more for bandwidth but gives real access control.                                  | Milestone 7  |
| Q8  | Who publishes exam results, and what grading scale applies?                        | The assigned teacher or an administrator publishes. Marks and percentage only, until you supply a scale.                                                   | Milestone 8  |
| Q9  | How long are records of former students and unsuccessful enquiries kept?           | Keep everything until you set a policy. Take legal advice, because the records concern minors.                                                             | Milestone 10 |
| Q10 | Which export formats and templates are needed?                                     | PDF for receipts and result sheets, CSV for every table report.                                                                                            | Milestone 10 |

## Made

### D1. Authorization is decided in the database

RLS policies and database functions make every binding decision. The proxy, pages and menus repeat the check only for a
better experience. The Flutter apps will rely on the same rules.

### D2. Permissions carry a scope

A role grants a permission with a reach: institute, assigned, own or linked. One table then describes "a teacher reads
attendance for assigned batches". The six roles and their grants are fixed in Phase 1; administrators decide who holds
which roles. Custom roles can come later without a schema change.

### D3. Cross-institute references are impossible, not just forbidden

Composite foreign keys include `institute_id`. RLS is the first wall and the constraint is the second.

### D4. Balances and paid status are calculated

They are derived from transactions, so they cannot drift.

### D5. Sensitive writes go through PostgreSQL functions

Admission conversion, payments, attempts and publication each run in one transaction. Edge Functions are kept for work
that needs a secret or an outside service, such as inviting users.

### D6. Every page renders per request

The Content Security Policy uses a fresh nonce for each request, which static pages cannot carry. The pages are personal
anyway. For this reason `cacheComponents` and `partialPrefetching`, which the Next.js template turns on, are off.

### D7. Pinned versions

| Package               | Version | Note                                                                        |
| --------------------- | ------- | --------------------------------------------------------------------------- |
| Node.js               | 24      | `.nvmrc`                                                                    |
| Next.js               | 16.5.3  |                                                                             |
| React                 | 19.3.1  |                                                                             |
| TypeScript            | 6.0.3   | 7.x exists, but typescript-eslint accepts only versions below 6.1           |
| ESLint                | 9.39.5  | 10.x exists, but the React plugin in Next.js's config supports only up to 9 |
| Tailwind CSS          | 4.3.3   | Chosen by the Next.js template with its matching Turbopack loader           |
| shadcn/ui CLI         | 4.24.1  | Radix base, Nova style                                                      |
| @supabase/supabase-js | 2.121.0 |                                                                             |
| @supabase/ssr         | 0.12.7  | Before 1.0, so read its changelog before updating                           |
| Supabase CLI          | 3.8.0   |                                                                             |
| TanStack Query        | 5.109.0 |                                                                             |
| Zod                   | 4.6.7   |                                                                             |
| Recharts              | 3.8.0   | Version required by the shadcn chart component                              |
| Vitest                | 5.1.2   |                                                                             |
| Playwright            | 1.66.1  |                                                                             |

All versions are exact (`save-exact` in `.npmrc`).

### D8. Invitation only

Public sign-up is off in the Supabase config. The hosted project needs the same setting.

### D9. Additions to the recommended folder structure

`src/proxy.ts` is the file Next.js 16 uses in place of `middleware.ts`. `src/lib/security` holds the CSP. `/preview` is
a review page for the layouts; it holds no data and never runs on a Vercel production deployment. `src/app/(dashboard)`
is created in Milestone 2 with the first real page.

### D10. Where the project lives

The owner supplied a public GitHub repository, a Supabase project in Ireland (eu-west-1) and Vercel projects, and
confirmed the public repository and the region. Vercel runs in Dublin (`dub1`) to be near the database.

### D11. Payments settle the oldest installment first

An allocation table would repeat what the order of due dates already says, so there is none.

### D12. PDF through the print dialog

Receipts and result sheets are print pages. This avoids a PDF service. CSV covers every report table.

### D13. Browsers upload straight to Storage

Server Actions limit the size of a request. Storage policies check each upload instead.

### D14. Work branch

Vercel publishes `main` to production, so work goes to `build/phase-1` until the owner approves a release.

### D15. Video in the lesson

Uploaded videos play from private storage through a signed link that lasts four hours, because a player keeps asking for
parts of the file. The Content Security Policy allows frames from YouTube (no-cookie) and Vimeo only. Other addresses stay
links.

### D16. Branches do not limit access

A branch or department is a label for filters and reports. Access by branch comes with the branch manager role.

### D17. Automatic matching is careful

A deposit is matched by itself only when the amount is equal, the date is near, the payment's reference has at least six
characters and is part of the bank's text, and no other pair is possible. Everything else is left to a person.

### D18. The QR code holds no personal data

The code on an ID card is a random value. Only signed-in staff can turn it into a student, and a blocked card stops at once.
A scan does not save anything: someone could hold up a photo of a card, so the teacher checks the sheet and submits it.

### D19. A GPS check-in is a hint, not attendance

A phone can report a false location, so a check-in only appears next to the name on the teacher's sheet. The students are
mostly minors, so EduMame stores the distance from the institute and not where the student was.

### D20. A branch manager sees one branch (confirmed by the owner on 28 December 2026)

The scope `branch` covers the batches and staff of the branch in the manager's own staff record. Only an administrator can
change that record. The role reads, and decides about student leave. To widen it, change its rows in `role_permissions` and in
the catalogue. The librarian can only look up students until the owner chooses a library module.

### D21. How pay is calculated (confirmed by the owner on 28 December 2026)

- Salary pay = monthly salary × (days employed − unpaid days) ÷ calendar days of the month.
- Unpaid days are absent days, half of each half day, and approved leave of the type unpaid. A day without a mark is paid.
- A lecture counts when its attendance was submitted. If two teachers share a subject, the one who took it is paid.
- PF, tax and extras are typed in, because their rules depend on the person and change by law.
- The accountant prepares and an administrator approves. With several administrators, nobody approves their own payslip.

### D22. Live classes run inside EduMame on a LiveKit server

The owner decided on 29 December 2026 that nobody should leave EduMame for a class. LiveKit is open source (Apache 2.0), so
the institute can run it on its own server. LiveKit also sells the same server as a service, so the institute can change
between the two by changing three settings. Vercel and Supabase cannot carry the video themselves.

- The database decides who enters and when. The web server signs a pass for one room and one person.
- A student only watches, listens and writes until the teacher allows more.
- The teacher's browser records the class into a file, because a recording service on the server needs about 4 more
  processors and paid storage. If that browser closes, the unsaved recording is lost.
- The chat was not stored at first. Since 0.8.0 it is, see D28.

### D23. Percentile, weak topics and leaderboard points

The percentile is the share of students with the same or fewer marks, as entrance exams in India use it. A topic is weak below
50% of the marks in at least 3 questions. The leaderboard counts exams 60, attendance 20 and work on time 20, and leaves out
a part that has no records in that month. An absent student gets 0 for that exam. Families see only the points of others.

### D24. The Android app covers students, parents and teachers first

The specification leaves screen parity open. The phone gets what people do away from a desk. Admissions, billing, users,
reports, and creating content and exams stay on the website, which also works in a phone browser.

### D25. One Flutter project in the same repository

The app lives in `mobile`, with Riverpod, GoRouter, Material 3 and the Supabase SDK, as the specification says. It holds no
business rules: the database functions and policies that guard the website guard the app. Push notifications need a Firebase
project of the owner, so the first version shows notifications inside the app only.

### D26. Practice is not an exam

Practice questions sit in the lesson, show the answers after a try and never touch marks, ranks or the leaderboard. Teachers see
the best result and the number of tries. Where a student stopped in a video stays private.

### D27. Returned work

A teacher returns work before it is marked. Only this student may then hand in after the due date. Marks stay final.

### D28. What is kept from a live class

The database holds polls, votes, questions, hands and the chat. The video server only tells the others that something changed.
Students are told this before they enter.

- The log measures two things: when the student was in the class, and whether the page was in front. No camera analysis.
- It counts a student as present after half of the class, and as late after 10 minutes. This only fills in the sheet. The
  teacher checks and submits it, as in D19.
- A right quiz answer earns 500 points and up to 500 more for speed. They count in this class only, never as marks.
- The right answer and the points of a quiz are not sent to students before it closes.

### D29. Videos at a video host

Recordings and long videos go to Bunny Stream, which makes the smaller sizes. The owner chose it on 30 December 2026.

- The browser uploads the file straight to the host with a pass for this one video. The key of the library stays on the
  web server.
- The database decides who may watch. The web server then signs a link for one video that works for three hours. Someone who
  copies it can use it until then.
- Trimming only tells the player where to start and stop. The file stays complete, so a wrong trim can be undone, and a
  student with technical skill could see the rest.
- The silence at the ends is found by the voices in the class. A teacher who only writes at the end moves the end by hand.
- The player asks the host whether a video is ready, so no address for messages from the host is needed.
- The teacher's browser still records. If it closes during a class, the recording is lost. If an upload fails, the browser
  saves the file on the computer.

### D31. Anyone may ask to join, nobody joins without approval

D8 stays: public sign-up is off, and an account starts with an invitation. New on 1 January 2027 is a form that stores a request.

- Each institute opens its page itself. The default is closed, because the page makes its name and courses public.
- Visitors can call four database functions and read no table. This is the only access without an account.
- The form has no CAPTCHA, because that needs an outside service. The database stops at 60 requests an hour and 1,000 waiting
  requests for an institute, and 3 waiting requests for an email address.
- The email address is not checked before approval. The invitation goes to it, so only its owner can use the account.
- A parent whose name and phone match a guardian with another email address is refused, so that nobody takes over the access to
  a child.
- Requests are kept like enquiries, see Q9.

### D30. Watermark instead of DRM

A moving name and email makes a leaked video traceable. It does not stop a screen recording in a browser. Real copy protection
(Widevine, FairPlay) costs extra at the video host and waits until the owner asks for it. The app will block screenshots.

### D31. Videos without a connection

A student saves a video in up to 480p. Each piece is encrypted with AES-256, and the key lies in the key store of Android.

- It plays for 7 days without a connection. Each time the app is online it asks whether the student may still watch, and
  deletes what they lost access to. Turning the clock back does not help.
- Signing out deletes all saved videos.
- The app decrypts one piece at a time in memory and hands it to its own player. A phone whose owner has broken its
  protection can still leak a video, as with every app without DRM.
