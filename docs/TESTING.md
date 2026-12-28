# Testing

| Layer              | Tool                    | Location         | Command                                  | State                 |
| ------------------ | ----------------------- | ---------------- | ---------------------------------------- | --------------------- |
| Unit and component | Vitest, Testing Library | `tests/unit`     | `npm test`                               | Running               |
| End-to-end         | Playwright              | `tests/e2e`      | `npm run build`, then `npm run test:e2e` | Running               |
| Database and RLS   | pgTAP, Supabase CLI     | `supabase/tests` | `npm run db:test`                        | Starts in Milestone 2 |

End-to-end tests use the production build, on desktop and phone sizes. To use an installed Chrome instead of downloading
Playwright's browser, set `PLAYWRIGHT_CHANNEL=chrome`.

GitHub Actions runs formatting, lint, types, unit tests, build and end-to-end tests on each pull request. The workflow
has not run yet, because there is no GitHub repository.

## Rules

- Each permission gets an allow test and a deny test in the database.
- Database tests use two institutes, and try to cross between them for every table.
- Each function in [API_CONTRACTS.md](API_CONTRACTS.md) is tested for success, refusal, repeat calls and, where it
  matters, parallel calls.
- A bug fix starts with a test that fails.
- Only results of commands that really ran go into [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Priority coverage

| Area                                                       | Milestone |
| ---------------------------------------------------------- | --------- |
| Authentication, role permissions, tenant isolation         | M2        |
| Admission conversion, enrollment, parent limits, documents | M4        |
| Attendance submission                                      | M5        |
| Fee calculations, duplicate payments, receipts             | M6        |
| Assignment submission, learning files                      | M7        |
| Exam eligibility, timing, submission, result publication   | M8        |
