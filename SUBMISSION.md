# Submission

**Candidate:** Abhishek Gupta

| Item | Where |
| --- | --- |
| Live app | TODO: paste the live URL |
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
5. Type in both tabs within a few seconds of each other. The later save is refused and offers a choice instead of overwriting.

## Status

**Working end to end:** create, rename, edit, autosave, reopen, delete, `.txt`/`.md`/`.docx` import, sharing with view and edit roles, removing access, conflict protection.

**Partial by design:** sign-in uses demo accounts, imports leave out images and flatten tables, and other people's edits appear within 10 seconds rather than live.

**Next 2 to 4 hours:** version history, browser tests in CI, real sign-in with invitations, Markdown export.
