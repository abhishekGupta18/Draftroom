# Architecture note

## Priorities

I treated this as one product slice: **bring in or write a document, share it, and never lose anyone's work.** Three things got the depth.

1. **Access rules on the server.** One SQL query decides which documents a user can reach and with what role, and every document endpoint goes through it. A document you cannot access returns 404, the same as one that does not exist.
2. **No silent data loss.** Two people can have a shared document open without live collaboration, so the dangerous case is one save wiping out another. Each save names the version it started from, and the database refuses it if that version is out of date.
3. **Formatting that survives.** The editor, the save endpoint and the file importer all use the same schema definition, in `shared/`.

## Shape

```
Browser (React + TipTap)
   |  JSON over HTTP, signed token
NestJS: auth guard > validation > documents service > file import
   |  SQL
Postgres: Neon when deployed, embedded PGlite locally and in tests
```

| Table | Holds |
| --- | --- |
| `users` | The three demo accounts |
| `documents` | Owner, title, content as JSON, version number, last editor |
| `document_shares` | One row per person per document, with the role `viewer` or `editor` |
| `document_versions` | Earlier content, who saved it and when |

## Decisions

| Decision | Why | Cost |
| --- | --- | --- |
| Store content as editor JSON, checked on every save | Keeps structure exactly. A crafted request cannot store a script that later runs in a colleague's browser. | Content needs converting for any export |
| Refuse out-of-date saves instead of real-time merging | Real-time editing (CRDTs, WebSockets) would have used most of the time budget. This makes sharing safe for far less. | Two people typing at once get a conflict to resolve |
| Write the document and its history in one SQL statement | They cannot drift apart, and a refused save leaves no trace in the history | One longer query (`SAVE_WITH_HISTORY`) |
| Group one person's saves within ten minutes | Autosave would otherwise fill the history with near-identical entries | Steps inside one ten-minute stretch cannot be restored separately |
| Hide history from viewers | It can contain text the author later removed | Viewers cannot see what changed |
| Check for other people's changes every 10 seconds | Shared documents feel current without WebSockets | Up to 10 seconds of delay |
| Embedded Postgres locally, hosted Postgres when deployed | Reviewers install nothing, and both run the same SQL | Two small driver adapters |
| Plain SQL, no ORM | Three tables and about a dozen queries, all readable in one place | More manual work if the schema grows |
| Demo accounts without passwords | Sharing can be tested in seconds. The token is still signed and checked by the API. | Not real authentication: anyone with the link can use any demo account |
| Token in per-tab storage | Two accounts can be open side by side | An httpOnly cookie would be safer with real accounts |
| One service serves the API and frontend | One URL, one deployment, no CORS | They cannot be scaled separately |

## Left out on purpose

Real sign-up, live cursors, comments, export, images and tables, folders and search.

From the optional list I took two items. Role-based sharing, because view-only access changes what sharing means. Then, once the app was deployed and tested, version history, because it completes the promise not to lose anyone's work.

## Known limits

- If you leave with the browser's own Back button while a conflict is unresolved, the unsaved edits are lost. The app's back button stops you first.
- Renames are last-write-wins.
- History entries are kept until the document is deleted.
- There is no rate limiting on the public demo.
- The browser flows were checked with a script that is not part of this repository. Only the API tests are.

## Next 2 to 4 hours

1. Browser tests in CI for the edit, share, conflict and history flows.
2. Real sign-in, with invitations to people who do not have an account yet.
3. Highlighting what changed between two versions.
4. Markdown export.
