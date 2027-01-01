# Redesign notes

## Morning summary

**Done on the website:** new colors and letters, a short menu for every role, a bar with the daily pages on phones, search with
Ctrl+K, Help with the steps of each task, a home page that starts with "To do now", tables that become cards on phones, a quick
view of a student, a calm exam screen with a question overview and marks, light and dark colors.

**Done in the phone app** (branch `ui/ux-app`): the same colors and page names, "To do now" for every role, the More page in
groups with one line for each entry, and "How it works".

**Not done:** the live website still has the old design, because the instructions said both "push to live" and "do not deploy".
An iPhone app needs a Mac, so it was not built or tried. The Android and iPhone code is the same.

**How to see it:** `npm run build`, then `npm run start -- --port 3100` with the local database running. Every shared part is on
`/preview/administrator` when `ENABLE_LAYOUT_PREVIEW=true`.

Branch `ui/ux`, from `main` at version 0.9.0. The owner named the branch `ui/ux`, so it is not called `ui-redesign`.

## What the project is

- Next.js 16 App Router, TypeScript strict, Tailwind 4, shadcn/ui on Radix, lucide icons, Recharts, Supabase.
- 89 pages and 9 roles: administrator, branch manager, admission staff, receptionist, accountant, teacher, librarian, student,
  parent. The database decides what each person may see (Row-Level Security).
- Shared parts: app shell, sidebar, page header, section, data table, list toolbar, pagination, status badge, stat card, form
  dialog, empty and error states.

## The worst problems found

1. **Too much at once.** A student sees 27 menu entries, an administrator 36, all at the same level. The four or five that matter
   every day do not stand out.
2. **The home page lists numbers, not work.** An administrator gets nine equal boxes, most of them zero. Nothing says what to do
   next.
3. **No page says what it is for.** Most list pages have a title only. Words such as "Reconciliation" or "Learning content" do not
   explain themselves.
4. **No path through a task.** Bringing in a student crosses five pages, and no page shows the order.
5. **Small targets.** Buttons and fields are 32 pixels high. On a phone every move needs the hidden menu.
6. **Tables on a phone** scroll sideways inside the page.
7. Colors are mixed: theme tokens, but also fixed Tailwind colors in badges and some pages.

## Plan, screen by screen

| Screen                       | Pattern                                                                                             |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| All                          | Short menu for each role, the rest under closed groups; phone bar; Help with the steps of each task |
| All                          | Search for pages, people and records with Ctrl+K                                                    |
| Home, every role             | "To do now" first, each with one button; then common tasks; then numbers and charts                 |
| Lists (students, fees, ...)  | One line that says what the page is for; rows become cards on a phone                               |
| Students                     | Quick view: contacts, batches and dues without leaving the list                                     |
| Exam in progress             | No menu, question navigator, flag for review, timer and saving state                                |
| Detail pages, forms, sign-in | New colors, larger fields and buttons, same structure                                               |

## Progress

### Steps 1 to 3: colors, parts, menu, home

- Tokens for the Sky colors in `src/app/globals.css`, light and dark. Inter is the letter type, loaded by Next.js.
- Secondary text is #475569 everywhere, not #64748B, so that it can be read on every background.
- Buttons and fields are 40 pixels high, 44 or more for the phone bar.
- `src/config/navigation.ts` holds the daily pages of each role and one plain sentence about each page. All other pages are in
  closed groups under "More". Addresses did not change.
- New names: "Home", "Lessons" (Learning content), "Exams" (Examinations), "Doubts", "Bank and cash check" (Reconciliation). A
  student sees "My record" and "My batch", a parent "My children".
- `src/config/workflows.ts` holds the steps of each task. A test checks that each role can open its steps.
- The color choice moved from the top bar to the account menu.

### Step 4: other screens

- Pages keep their structure, because they are built from the same few parts. Those parts changed.
- Students: quick view. Exam in progress: no menu, overview of questions, "Check again later", state of saving.
- States have an icon and a word, never a color alone.

### Step 5: dark colors, sizes, accessibility

- axe found a search button whose name did not match its text, and error text with too little contrast. Both are corrected. The
  tests now also cover dark colors, the search and the help.

### Every screen

- 80 kinds of website screens were pictured on a computer and a phone, and about 40 app screens on an emulator. Corrected: two
  columns of details on phones, the background of attendance lists, the width of the printed result sheet.
- Not pictured, because they need a request, a payslip or a running class: the live classroom, the page of one request to join,
  the printed payslip, certificate and question paper. They use the same parts, and the browser tests open most of them.

## Skipped, and why

- **Remembered filters:** a list that hides rows because of a filter from last week confuses a new user.
- **Table density and choice of columns:** two more settings work against the wish for a simpler system.
- **Bulk actions with Undo:** the database has no such actions, and business rules were not to change.
- **Sorting by a click on a column:** the lists are sorted by the database in one order. It needs a change of every list.
- **An own date picker:** the one of the browser works with keyboard, phone and screen reader.
- **A wizard for long forms:** the admission form is one page, and the join page is already in steps.

## Ideas, best first (not built)

1. Take attendance with one button "All present", then correct the exceptions, from the home page of a teacher.
2. Record a payment straight from the search result of a student.
3. A reminder to families about overdue fees, sent from the "To do now" list. It needs a decision about messages.
4. Copy last week's assignments and lessons into a new batch.
5. Sorting by column in students, fees and results.

## Needed from the owner

- A yes or no to publishing the redesign on the live website. The database does not change.
- A Mac, or a paid build service, for the iPhone app.
