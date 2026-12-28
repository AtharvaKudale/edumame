# Known issues

| #   | Issue                                                                                                   | Effect                                                  | Plan                                                         |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | The hosted database has no migrations yet                                                               | The hosted site cannot be used                          | [Deployment](DEPLOYMENT.md), steps 1 to 5                    |
| 2   | One dashboard load hung for 30 seconds during a screenshot run, with a server error whose text was lost | Unknown. 343 further loads were fine, the slowest 0.8 s | Watch the server log                                         |
| 3   | The administrator attendance report takes about 1 second for 90 days with 3,000 students                | Noticeable wait                                         | Summarize by day if real data grows that far                 |
| 4   | Videos open at their host, not in a player inside the page                                              | Anyone with the link can open an unlisted video         | Question Q7                                                  |
| 5   | Notifications appear in the app only; no email or text message                                          | Families must open the app                              | Needs a provider and approval                                |
| 6   | Three Vercel projects build the same repository                                                         | Repeated builds                                         | The owner removes two                                        |
| 7   | Next.js: the build downloads the Geist font from Google                                                 | A build without internet access fails                   | Accept, or store the font in the repository                  |
| 8   | npm 12 blocks the installer inside `npx shadcn`                                                         | `npx shadcn add` stops with `EALLOWSCRIPTS`             | Use `node node_modules/shadcn/dist/index.js add <component>` |
