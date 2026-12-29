import type { Db } from './db.js';

export const DEMO_USERS = [
  { id: 'maya', name: 'Maya Rao', email: 'maya@draftroom.test', color: '#1f4e8c' },
  { id: 'ben', name: 'Ben Carter', email: 'ben@draftroom.test', color: '#a13d63' },
  { id: 'chloe', name: 'Chloe Diaz', email: 'chloe@draftroom.test', color: '#1d7a5f' },
];

const text = (value: string, ...marks: string[]) => ({
  type: 'text',
  text: value,
  ...(marks.length && { marks: marks.map((type) => ({ type })) }),
});
const paragraph = (...content: object[]) => ({ type: 'paragraph', content });
const heading = (level: number, value: string) => ({ type: 'heading', attrs: { level }, content: [text(value)] });
const list = (type: 'bulletList' | 'orderedList', items: object[][]) => ({
  type,
  content: items.map((item) => ({ type: 'listItem', content: [paragraph(...item)] })),
});

const ONBOARDING = {
  type: 'doc',
  content: [
    heading(1, 'Onboarding revamp'),
    paragraph(
      text('New customers take '),
      text('nine days', 'bold'),
      text(' to reach their first shared document. We want that under '),
      text('two', 'bold'),
      text('.'),
    ),
    heading(2, 'What we heard'),
    list('bulletList', [
      [text('People import an existing file before they write anything new.')],
      [text('Nobody finds the share button until someone '), text('asks', 'italic'), text(' them for access.')],
    ]),
    heading(2, 'Next steps'),
    list('orderedList', [
      [text('Ben drafts the import flow.')],
      [text('Chloe reviews the copy.')],
      [text('Maya signs off by '), text('Friday', 'underline'), text('.')],
    ]),
  ],
};

const INTERVIEW = {
  type: 'doc',
  content: [
    heading(1, 'Customer interview questions'),
    paragraph(
      text('Thirty minutes, one note taker. Start with the '),
      text('last', 'italic'),
      text(' document they shared.'),
    ),
    list('orderedList', [
      [text('Who did you send it to, and how?')],
      [text('What happened after you sent it?')],
      [text('What did you have to explain that the document should have said?')],
    ]),
  ],
};

/** Adds the demo accounts, plus two shared documents the first time the database is used. */
export async function seed(db: Db) {
  const existing = await db.one<{ id: string }>('select id from users limit 1');
  for (const user of DEMO_USERS) {
    await db.query(`insert into users (id, name, email, color) values ($1, $2, $3, $4) on conflict (id) do nothing`, [
      user.id,
      user.name,
      user.email,
      user.color,
    ]);
  }
  if (existing) return;

  await addDocument(db, 'maya', 'Onboarding revamp', ONBOARDING, { ben: 'editor', chloe: 'viewer' });
  await addDocument(db, 'ben', 'Customer interview questions', INTERVIEW, { maya: 'viewer' });
}

async function addDocument(db: Db, owner: string, title: string, content: object, access: Record<string, string>) {
  const doc = await db.one<{ id: string }>(
    `insert into documents (owner_id, title, content, updated_by) values ($1, $2, $3, $1) returning id`,
    [owner, title, JSON.stringify(content)],
  );
  for (const [user, role] of Object.entries(access)) {
    await db.query('insert into document_shares (document_id, user_id, role) values ($1, $2, $3)', [
      doc!.id,
      user,
      role,
    ]);
  }
}
