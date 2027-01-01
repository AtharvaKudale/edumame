# Redesign notes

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

| Screen                       | Pattern                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| All                          | Short menu for each role, the rest under closed groups; phone bar; Help with the steps of each task |
| All                          | Search for pages, people and records with Ctrl+K                                                   |
| Home, every role             | "To do now" first, each with one button; then common tasks; then numbers and charts                |
| Lists (students, fees, ...)  | One line that says what the page is for; rows become cards on a phone                              |
| Students                     | Quick view: contacts, batches, attendance and dues without leaving the list                        |
| Exam in progress             | No menu, question navigator, flag for review, timer and saving state                               |
| Detail pages, forms, sign-in | New colors, larger fields and buttons, same structure                                              |
