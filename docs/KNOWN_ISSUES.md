# Known issues

| #   | Issue                                                                  | Effect                                         | Plan                                                         |
| --- | ---------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| 1   | `/login` shows a notice and `/dashboard` does not exist                | Nobody can sign in                             | Milestone 2                                                  |
| 2   | The Supabase clients have not talked to a real project                 | Session refresh is type-checked but not proven | Test on the local stack at the start of Milestone 2          |
| 3   | The database design has not been run as SQL                            | Some constraints may need changes              | Migrations and tests in Milestone 2                          |
| 4   | The CI workflow has never run                                          | It may need small fixes                        | First push to GitHub                                         |
| 5   | The build downloads the Geist font from Google                         | A build without internet access fails          | Accept, or store the font in the repository                  |
| 6   | npm 12 blocks the installers inside `create-next-app` and `npx shadcn` | `npx shadcn add` stops with `EALLOWSCRIPTS`    | Use `node node_modules/shadcn/dist/index.js add <component>` |
