# EduMame

One platform for an education institute: admissions, academics, attendance, fees, learning and examinations, with
portals for nine roles.

**Phase 1, web application.** All web modules are built and tested on a local database. The hosted setup is not finished yet.
See [project status](docs/PROJECT_STATUS.md).

## Start

You need Node.js 24 and npm.

```bash
npm install
npm run db:start
cp .env.example .env.local
npm run dev
```

`npm run db:start` needs Docker and downloads several images the first time. Copy the API URL and the publishable key it
prints into `.env.local`. It also loads synthetic data; the test accounts are at the top of `supabase/seed.sql`.

Open <http://localhost:3000> and sign in. To see the portal layouts without data, set `ENABLE_LAYOUT_PREVIEW=true` and
open <http://localhost:3000/preview/administrator>.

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
| `npm run video:start`      | Start a video server for live classes locally    |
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
