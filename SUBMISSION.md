# Submission

**Candidate:** Abhishek Gupta

| Item | Where |
| --- | --- |
| Live app | https://draftroom-p90j.onrender.com |
| Walkthrough video | `walkthrough-video-url.txt` |
| Source code | `shared/`, `server/`, `client/` |
| Setup and run instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Automated tests | `server/test/api.test.ts` |
| Screenshots | `docs/screenshots/` |
| Files to try importing | `samples/` |
| Deployment config | `render.yaml`, `.env.example` |

## Test accounts

Maya Rao, Ben Carter and Chloe Diaz. No passwords: pick one on the first screen. The live app may take about a minute to wake up.

## Two-minute review

1. Open the app in two tabs. Pick **Maya** in one and **Ben** in the other.
2. As Maya, choose **Import file** and use `samples/Project brief.docx`.
3. Choose **Share** and give `ben@draftroom.test` **Can view**. Ben sees it under **Shared with you** when you return to his tab, without a toolbar.
4. Change Ben to **Can edit**. His open document becomes editable within 10 seconds.
5. Put the two tabs in separate windows, side by side. Type a word in one, then straight away (within half a second) click into the other and type. One save is refused and offers a choice instead of overwriting. If you wait longer, the second window simply picks up the first person's change.
6. Open **Version history** (the clock icon), pick an earlier version and restore it.

## Status

**Working end to end:** create, rename, edit, autosave, reopen, delete, `.txt`/`.md`/`.docx` import, sharing with view and edit roles, removing access, conflict protection.

**Optional extras:** view and edit roles, and version history with restore.

**Partial by design:** sign-in uses demo accounts, imports leave out images and flatten tables, and other people's edits appear within 10 seconds rather than live.

**Next 2 to 4 hours:** browser tests in CI, real sign-in with invitations, highlighting what changed between versions, Markdown export.
