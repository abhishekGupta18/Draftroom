import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { connectInMemory, Db } from '../src/db/db.js';
import { prepareDatabase, startHistory } from '../src/db/schema.js';

/** Runs the real app over HTTP against an in-memory Postgres. Nothing is mocked. */
let app: NestExpressApplication;
let db: Db;
const tokens: Record<string, string> = {};

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
const as = (user: string, method: Method, path: string) =>
  request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${tokens[user]}`);

const doc = (...content: object[]) => ({ type: 'doc', content });
const p = (text: string, ...marks: object[]) => ({ type: 'paragraph', content: [{ type: 'text', text, marks }] });

async function createDocument(user = 'maya') {
  return (await as(user, 'post', '/documents').expect(201)).body as { id: string; version: number };
}
const share = (id: string, user: string, role: string) =>
  as('maya', 'post', `/documents/${id}/shares`).send({ email: `${user}@draftroom.test`, role });
const importFile = (name: string, bytes: Buffer | string) =>
  as('maya', 'post', '/documents/import').attach('file', Buffer.from(bytes), name);

beforeAll(async () => {
  db = connectInMemory();
  await prepareDatabase(db);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Db)
    .useValue(db)
    .compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();
  for (const user of ['maya', 'ben', 'chloe']) {
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ userId: user }).expect(200);
    tokens[user] = response.body.token;
  }
});

afterAll(() => app.close());

describe('sign-in', () => {
  it('rejects requests without a valid token', async () => {
    await request(app.getHttpServer()).get('/api/documents').expect(401);
    await request(app.getHttpServer()).get('/api/documents').set('Authorization', 'Bearer maya').expect(401);
  });
});

describe('editing', () => {
  it('saves formatting and returns it unchanged when the document is reopened', async () => {
    const { id, version } = await createDocument();
    const content = doc(
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Plan' }] },
      p('Bold and underlined', { type: 'bold' }, { type: 'underline' }),
      { type: 'orderedList', attrs: { start: 1, type: null }, content: [{ type: 'listItem', content: [p('First')] }] },
    );
    await as('maya', 'patch', `/documents/${id}`).send({ title: '  Launch plan ' }).expect(200);
    await as('maya', 'put', `/documents/${id}/content`).send({ content, baseVersion: version }).expect(200);

    const { body } = await as('maya', 'get', `/documents/${id}`).expect(200);
    expect(body.title).toBe('Launch plan');
    expect(body.version).toBe(version + 1);
    expect(body.content.content[0]).toMatchObject({ type: 'heading', attrs: { level: 2 } });
    expect(body.content.content[1].content[0].marks.map((mark: { type: string }) => mark.type).sort()).toEqual([
      'bold',
      'underline',
    ]);
    expect(body.content.content[2].type).toBe('orderedList');
  });

  it('refuses a save based on an old version instead of overwriting newer work', async () => {
    const { id, version } = await createDocument();
    await share(id, 'ben', 'editor').expect(201);
    await as('ben', 'put', `/documents/${id}/content`)
      .send({ content: doc(p('From Ben')), baseVersion: version })
      .expect(200);

    const conflict = await as('maya', 'put', `/documents/${id}/content`)
      .send({ content: doc(p('From Maya')), baseVersion: version })
      .expect(409);
    expect(conflict.body).toMatchObject({ currentVersion: version + 1 });
    expect(conflict.body.message).toContain('Ben Carter');

    const { body } = await as('maya', 'get', `/documents/${id}`);
    expect(JSON.stringify(body.content)).toContain('From Ben');
  });

  it('lets only one of two simultaneous saves win', async () => {
    const { id, version } = await createDocument();
    const save = (text: string) =>
      as('maya', 'put', `/documents/${id}/content`).send({ content: doc(p(text)), baseVersion: version });
    const statuses = (await Promise.all([save('A'), save('B')])).map((response) => response.status);
    expect(statuses.sort()).toEqual([200, 409]);
  });

  it.each([
    ['unknown node types', doc({ type: 'script', content: [] })],
    ['a fragment instead of a document', p('loose')],
    ['script links', doc(p('click', { type: 'link', attrs: { href: 'javascript:alert(1)' } }))],
  ])('rejects %s', async (_, content) => {
    const { id, version } = await createDocument();
    await as('maya', 'put', `/documents/${id}/content`).send({ content, baseVersion: version }).expect(400);
  });

  it('rejects an empty title', async () => {
    const { id } = await createDocument();
    const { body } = await as('maya', 'patch', `/documents/${id}`).send({ title: '   ' }).expect(400);
    expect(body.message).toContain('Give the document a title.');
  });
});

describe('sharing', () => {
  it('moves a document through no access, view, edit and back', async () => {
    const { id, version } = await createDocument();
    const benSaves = () =>
      as('ben', 'put', `/documents/${id}/content`).send({ content: doc(p('Hi')), baseVersion: version });

    await as('ben', 'get', `/documents/${id}`).expect(404);

    await share(id, 'ben', 'viewer').expect(201);
    const { body: list } = await as('ben', 'get', '/documents').expect(200);
    const inId = (documents: { id: string }[]) => documents.some((document) => document.id === id);
    expect(inId(list.shared)).toBe(true);
    expect(inId(list.owned)).toBe(false);
    await benSaves().expect(403);
    await as('ben', 'patch', `/documents/${id}`).send({ title: 'Mine now' }).expect(403);

    await share(id, 'ben', 'editor').expect(201);
    await benSaves().expect(200);

    await as('maya', 'delete', `/documents/${id}/shares/ben`).expect(204);
    await as('ben', 'get', `/documents/${id}`).expect(404);
  });

  it('keeps sharing and deleting with the owner', async () => {
    const { id } = await createDocument();
    await share(id, 'ben', 'editor').expect(201);
    await share(id, 'chloe', 'viewer').expect(201);

    await as('ben', 'post', `/documents/${id}/shares`)
      .send({ email: 'chloe@draftroom.test', role: 'editor' })
      .expect(403);
    await as('ben', 'delete', `/documents/${id}/shares/chloe`).expect(403);
    await as('ben', 'delete', `/documents/${id}`).expect(403);

    await as('ben', 'delete', `/documents/${id}/shares/ben`).expect(204); // leaving is allowed
    await as('maya', 'delete', `/documents/${id}`).expect(204);
    await as('maya', 'get', `/documents/${id}`).expect(404);
  });

  it('explains invalid invitations', async () => {
    const { id } = await createDocument();
    await share(id, 'nobody', 'viewer').expect(404);
    await share(id, 'maya', 'viewer').expect(400);
    await share(id, 'ben', 'admin').expect(400);
  });
});

describe('version history', () => {
  const save = (user: string, id: string, text: string, baseVersion: number) =>
    as(user, 'put', `/documents/${id}/content`)
      .send({ content: doc(p(text)), baseVersion })
      .expect(200);
  const versions = async (id: string) =>
    (await as('maya', 'get', `/documents/${id}/versions`).expect(200)).body as {
      version: number;
      savedBy: { name: string };
      restoredFrom: number | null;
    }[];

  it("groups one person's autosaves, and keeps the original and other people's work apart", async () => {
    const { id } = await createDocument();
    await share(id, 'ben', 'editor').expect(201);
    await save('maya', id, 'Draft', 1);
    await save('maya', id, 'Draft, finished', 2);
    await save('ben', id, 'Rewritten', 3);

    expect((await versions(id)).map(({ version, savedBy }) => [version, savedBy.name])).toEqual([
      [4, 'Ben Carter'],
      [3, 'Maya Rao'],
      [1, 'Maya Rao'],
    ]);
    const { body } = await as('maya', 'get', `/documents/${id}/versions/3`).expect(200);
    expect(JSON.stringify(body.content)).toContain('Draft, finished');
  });

  it('starts a new entry after ten minutes', async () => {
    const { id } = await createDocument();
    await save('maya', id, 'Morning', 1);
    await db.query(`update document_versions set started_at = now() - interval '11 minutes' where document_id = $1`, [
      id,
    ]);
    await save('maya', id, 'Afternoon', 2);
    expect((await versions(id)).map(({ version }) => version)).toEqual([3, 2, 1]);
  });

  it('restores an old version as a new one, so nothing is lost', async () => {
    const { id } = await createDocument();
    await share(id, 'ben', 'editor').expect(201);
    await save('maya', id, 'Good text', 1);
    await save('ben', id, 'Oops', 2);

    const { body } = await as('maya', 'post', `/documents/${id}/versions/2/restore`)
      .send({ baseVersion: 3 })
      .expect(201);
    expect(body.version).toBe(4);
    expect(JSON.stringify(body.content)).toContain('Good text');

    await save('maya', id, 'Good text, continued', 4);
    expect((await versions(id)).map(({ version, restoredFrom }) => [version, restoredFrom])).toEqual([
      [5, null],
      [4, 2],
      [3, null],
      [2, null],
      [1, null],
    ]);
  });

  it('does not restore over a save the person has not seen', async () => {
    const { id } = await createDocument();
    await save('maya', id, 'Newer', 1);
    await as('maya', 'post', `/documents/${id}/versions/1/restore`).send({ baseVersion: 1 }).expect(409);
    expect((await versions(id)).map(({ version }) => version)).toEqual([2, 1]);
  });

  it('is closed to viewers and strangers', async () => {
    const { id } = await createDocument();
    await share(id, 'chloe', 'viewer').expect(201);
    await as('chloe', 'get', `/documents/${id}/versions`).expect(403);
    await as('chloe', 'get', `/documents/${id}/versions/1`).expect(403);
    await as('chloe', 'post', `/documents/${id}/versions/1/restore`).send({ baseVersion: 1 }).expect(403);
    await as('ben', 'get', `/documents/${id}/versions`).expect(404);
    await as('maya', 'get', `/documents/${id}/versions/99`).expect(404);
  });

  it('gives documents from before this feature a starting point, once', async () => {
    const { id } = await createDocument();
    await save('maya', id, 'Existing text', 1);
    await db.query('delete from document_versions where document_id = $1', [id]);
    await startHistory(db);
    await startHistory(db);
    expect((await versions(id)).map(({ version }) => version)).toEqual([2]);
  });
});

describe('import', () => {
  it('turns Markdown into formatted content', async () => {
    const { body } = await importFile(
      'Release notes.md',
      '# v2\n\nNow **faster** and *calmer*.\n\n- one\n- two\n\n![logo](x.png)',
    ).expect(201);
    expect(body.document.title).toBe('Release notes');
    expect(body.document.role).toBe('owner');
    expect(body.document.content.content.map((node: { type: string }) => node.type).slice(0, 3)).toEqual([
      'heading',
      'paragraph',
      'bulletList',
    ]);
    expect(body.warnings).toEqual(['Images were left out.']);
  });

  it('keeps Word headings, bold and underline', async () => {
    const file = await Packer.toBuffer(
      new Document({
        sections: [
          {
            children: [
              new Paragraph({ text: 'Brief', heading: HeadingLevel.HEADING_1 }),
              new Paragraph({
                children: [new TextRun({ text: 'loud', bold: true }), new TextRun({ text: 'lined', underline: {} })],
              }),
            ],
          },
        ],
      }),
    );
    const { body } = await importFile('Brief.docx', file).expect(201);
    const [title, paragraph] = body.document.content.content;
    expect(title).toMatchObject({ type: 'heading', attrs: { level: 1 } });
    expect(paragraph.content[0]).toMatchObject({ text: 'loud', marks: [{ type: 'bold' }] });
    expect(paragraph.content[1]).toMatchObject({ text: 'lined', marks: [{ type: 'underline' }] });
  });

  it('treats markup in a text file as text', async () => {
    const { body } = await importFile('notes.txt', 'a <script>alert(1)</script>\n\nb').expect(201);
    expect(body.document.content.content).toHaveLength(2);
    expect(body.document.content.content[0].content[0].text).toBe('a <script>alert(1)</script>');
  });

  it('strips script links from imported Markdown', async () => {
    const { body } = await importFile('link.md', '[go](javascript:alert(1)) [ok](https://example.com)').expect(201);
    const json = JSON.stringify(body.document.content);
    expect(json).not.toContain('javascript:');
    expect(json).toContain('https://example.com');
  });

  it('opens an empty file as an empty document that can be saved', async () => {
    const { body } = await importFile('empty.txt', '').expect(201);
    await as('maya', 'put', `/documents/${body.document.id}/content`)
      .send({ content: body.document.content, baseVersion: 1 })
      .expect(200);
  });

  it('keeps non-English file names', async () => {
    const { body } = await importFile('योजना.txt', 'x').expect(201);
    expect(body.document.title).toBe('योजना');
  });

  it('rejects unsupported, corrupt and oversized files with a clear status', async () => {
    await importFile('photo.png', 'x').expect(415);
    await importFile('fake.docx', 'not a zip').expect(422);
    await importFile('binary.txt', Buffer.from([0xff, 0xfe, 0x00, 0x01])).expect(422);
    await importFile('big.txt', Buffer.alloc(2 * 1024 * 1024 + 1, 'a')).expect(413);
  });
});
