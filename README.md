# EduMame

One platform for an education institute: admissions, academics, attendance, fees, learning and examinations, with
portals for six roles.

**Phase 1, web application.** The foundation is ready. Sign-in and the business modules are not built yet. See
[project status](docs/PROJECT_STATUS.md).

## Start

You need Node.js 24 and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. To look at the portal layouts, set `ENABLE_LAYOUT_PREVIEW=true` in `.env.local` and open
<http://localhost:3000/preview/administrator>. The app runs without Supabase settings, but every private page then
sends you to the sign-in notice.

For the local database, start Docker and run `npm run db:start`. The first run downloads several images.

## Commands

| Command                    | Does                                             |
| -------------------------- | ------------------------------------------------ |
| `npm run dev`              | Start the development server                     |
| `npm run build`            | Build for production                             |
| `npm run lint`             | Check code rules                                 |
| `npm run typecheck`        | Check types                                      |
| `npm run format`           | Format all files                                 |
| `npm test`                 | Run unit and component tests                     |
| `npm run test:e2e`         | Run browser tests against the last build         |
| `npm run docs:permissions` | Rebuild the permission matrix from the catalogue |
| `npm run db:start`         | Start Supabase locally                           |
| `npm run db:test`          | Run database tests                               |

## Documents

| Document                                                     | Answers                                   |
| ------------------------------------------------------------ | ----------------------------------------- |
| [Product requirements](docs/PRODUCT_REQUIREMENTS.md)         | What are we building, and for whom?       |
| [Architecture](docs/ARCHITECTURE.md)                         | How do the parts fit together?            |
| [Database schema](docs/DATABASE_SCHEMA.md)                   | Which tables and rules?                   |
| [Diagrams](docs/ERD.md)                                      | How do the tables relate?                 |
| [Role and permission matrix](docs/ROLE_PERMISSION_MATRIX.md) | Who may do what?                          |
| [Feature matrix](docs/FEATURE_MATRIX.md)                     | What is the state of the 55 features?     |
| [Roadmap](docs/DEVELOPMENT_ROADMAP.md)                       | What comes next?                          |
| [Decisions](docs/DECISIONS.md)                               | What was decided, and what is still open? |
| [API contracts](docs/API_CONTRACTS.md)                       | Which server operations exist?            |
| [Security](docs/SECURITY.md)                                 | How is data protected?                    |
| [Testing](docs/TESTING.md)                                   | What is tested, and how?                  |
| [Deployment](docs/DEPLOYMENT.md)                             | How does it go live?                      |
| [Known issues](docs/KNOWN_ISSUES.md)                         | What does not work yet?                   |
| [Changelog](docs/CHANGELOG.md)                               | What changed?                             |
