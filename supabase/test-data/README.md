# Test school

A separate institute, "EduMame Test School", with invented records for every feature: 50 students, 10 parents, 5 teachers,
2 administrators, 1 admission officer and 1 accountant. Row-Level Security keeps it apart from every other institute.

- `create.sql` adds the records in one transaction. Dates are counted from the day it runs.
- `files.mjs` adds a logo, documents, lesson files and handed-in files through the API.
- `remove.sql` deletes the institute, its accounts and their records, and nothing else. It cannot be undone.

Every account ends with `@edumame.test`, which cannot receive email. All share one password, given as the psql variable
`password`. On the hosted project use a random one, and keep it in the git-ignored `.env.test-school.local`.

Running any of these on the hosted project needs the owner's approval. Added there on 28 December 2026 with approval.
