# Known issues

| #   | Issue                                                                                                   | Effect                                                  | Plan                                                         |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | One dashboard load hung for 30 seconds during a screenshot run, with a server error whose text was lost | Unknown. 343 further loads were fine, the slowest 0.8 s | Watch the server log                                         |
| 2   | The administrator attendance reports take 1 to 2 seconds for 90 days with 3,000 students                | Noticeable wait                                         | Summarize by day if real data grows that far                 |
| 3   | Notifications appear in the app only; no email or text message                                          | Families must open the app                              | Needs a provider and approval                                |
| 4   | Three Vercel projects build the same repository                                                         | Repeated builds                                         | The owner removes two                                        |
| 5   | Next.js: the build downloads the Geist font from Google                                                 | A build without internet access fails                   | Accept, or store the font in the repository                  |
| 6   | npm 12 blocks the installer inside `npx shadcn`                                                         | `npx shadcn add` stops with `EALLOWSCRIPTS`             | Use `node node_modules/shadcn/dist/index.js add <component>` |
| 7   | YouTube and Vimeo videos can be opened by anyone who has the address                                    | An unlisted video can be shared                         | Upload the video file instead; it stays private              |
| 8   | Uploaded files, videos included, are limited to 50 MB                                                   | Long recordings do not fit                              | Use YouTube or Vimeo for them                                |
