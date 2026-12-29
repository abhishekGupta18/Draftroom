# AI workflow note

## Tools

Claude (Opus 5.6, in the Claude app), working in a sandbox where it could write code, run it and drive a browser.

## Where it sped things up

- The first version of the NestJS API, React frontend and styling was generated from the assignment brief.
- The API tests, including the less obvious cases: two saves at the same moment, script links in Markdown, corrupt Word files, non-English file names.
- A scripted browser run with several accounts open at once, which is slow to repeat by hand.
- First drafts of this documentation.

## What was changed or rejected

| AI output or option | What happened |
| --- | --- |
| Default TipTap setup | **Changed.** It added an empty last line on open, which counted as an edit. Just opening a shared document saved it and could cause a false conflict. All API tests passed; a screenshot reading "Unsaved changes" gave it away. |
| First autosave code | **Changed.** Leaving during a save could load the page before that save finished. Saves now go through a queue that pages wait for. |
| Conflict message at the top of the page | **Changed.** It was off screen in a scrolled document. It now stays with the toolbar. |
| First version history styling | **Changed.** Rules meant for the list of versions also hit bullet lists inside the preview and drew a stray line. A screenshot showed it. |
| SQLite file, or Render's free Postgres | **Rejected.** Render's free tier wipes local files on restart and deletes free databases after 30 days. The app uses Neon. |
| Saving the editor's HTML | **Rejected.** Checked JSON keeps structure and avoids stored scripts. |

TODO (Abhishek): add what you personally changed or rejected after reviewing the code.

## How it was verified

- **Correctness:** 24 API tests run the real app over HTTP against an in-memory Postgres, with nothing mocked.
- **UX:** a scripted browser run covered create, format, reload, share, view-only, conflict, removing access, import, going offline and delete, with screenshots checked at desktop and phone width.
- **Reliability:** the same browser run was repeated in production mode against a real Postgres 16 server, including a restart to confirm the data stayed. Version history was then tested as an upgrade of that database, with documents saved by the earlier version.
- **Live site:** Claude repeated the access, import, conflict and delete checks against the deployed app, then created, formatted and reloaded a document in the browser. This was before version history was added.

TODO (Abhishek): add what you tested by hand, locally and on the live URL.
