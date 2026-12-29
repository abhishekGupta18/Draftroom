# Draftroom

A lightweight shared document editor: write with basic formatting, import a file, and share with a teammate as an editor or a viewer.

**Live app:** https://draftroom-p90j.onrender.com

The free host sleeps when idle, so the first visit can take about a minute.

## Demo accounts

There are no passwords. Pick an account on the first screen.

| Account | Starts with |
| --- | --- |
| Maya Rao, `maya@draftroom.test` | Owns "Onboarding revamp". Can view Ben's "Customer interview questions". |
| Ben Carter, `ben@draftroom.test` | Can edit Maya's "Onboarding revamp". |
| Chloe Diaz, `chloe@draftroom.test` | Can only view Maya's "Onboarding revamp". |

**To see sharing from both sides,** open the app in two browser tabs and pick a different account in each. Every tab keeps its own account.

## Run it locally

You need Node.js 22.12 or newer. There is no database to install and nothing to configure.

```bash
npm install
npm run dev
```

Open http://localhost:5173. Data is kept in `server/data`; delete that folder to start again.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the API tests against an in-memory Postgres |
| `npm run typecheck` | Type-checks server and client |
| `npm run build && npm start` | Runs the production build on http://localhost:3000 |

## What it does

- **Documents:** create, rename, edit, reopen, delete. Changes save by themselves after a pause in typing.
- **Formatting:** bold, italic, underline, three heading levels, bulleted and numbered lists, quotes, undo and redo.
- **File import:** `.txt` (UTF-8), `.md` and `.docx`, up to 2 MB. The file becomes a new document you own. Images are left out and tables become plain text, and the app says so when it happens. Try the files in `samples/`.
- **Sharing:** the owner grants view or edit access by email, changes it, or removes it. Owned and shared documents are listed separately, and each document carries its owner's colour.
- **Version history:** see who saved what and when, preview an earlier version, and restore it. A restore is saved as a new version, so it can be undone too. One person's saves within ten minutes share an entry.
- **Conflicts:** if someone else saved first, your save is refused rather than overwriting theirs. You can keep your version as a copy or open the latest.

| | Viewer | Editor | Owner |
| --- | --- | --- | --- |
| Read | Yes | Yes | Yes |
| Edit and rename | | Yes | Yes |
| See and restore earlier versions | | Yes | Yes |
| Share and delete | | | Yes |

## Deploy

The app is one web service (API and frontend together) plus a Postgres database.

1. Create a free project at [neon.com](https://neon.com) and copy its connection string.
2. Push this folder to a GitHub repository.
3. In [Render](https://dashboard.render.com), choose **New > Blueprint**, select the repository, and paste the connection string as `DATABASE_URL`. `render.yaml` supplies everything else.

Tables and demo accounts are created on first start. Any host that runs Node works with the variables in `.env.example`.

## Project layout

```
shared/   What a document may contain, used by both sides
server/   NestJS API: auth, documents, sharing, import, database
client/   React frontend with the TipTap editor
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the decisions and [AI_WORKFLOW.md](AI_WORKFLOW.md) for how AI was used.
