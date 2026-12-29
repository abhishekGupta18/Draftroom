import type { Db } from './db.js';
import { seed } from './seed.js';

/** Idempotent, so it runs on every boot. A growing app would move to numbered migrations. */
const STATEMENTS = [
  `create table if not exists users (
     id    text primary key,
     name  text not null,
     email text not null unique,
     color text not null
   )`,
  `create table if not exists documents (
     id         uuid primary key default gen_random_uuid(),
     owner_id   text not null references users(id),
     title      text not null,
     content    jsonb not null,
     version    integer not null default 1,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now(),
     updated_by text not null references users(id)
   )`,
  `create index if not exists documents_owner_idx on documents(owner_id)`,
  `create table if not exists document_shares (
     document_id uuid not null references documents(id) on delete cascade,
     user_id     text not null references users(id),
     role        text not null check (role in ('viewer', 'editor')),
     created_at  timestamptz not null default now(),
     primary key (document_id, user_id)
   )`,
  `create index if not exists document_shares_user_idx on document_shares(user_id)`,
  `create table if not exists document_versions (
     document_id   uuid not null references documents(id) on delete cascade,
     version       integer not null,
     content       jsonb not null,
     saved_by      text not null references users(id),
     started_at    timestamptz not null default now(),
     saved_at      timestamptz not null default now(),
     restored_from integer,
     primary key (document_id, version)
   )`,
];

async function migrate(db: Db) {
  for (const statement of STATEMENTS) await db.query(statement);
}

/** Gives documents that have no history yet (seeded, or older than this feature) their first entry. */
export async function startHistory(db: Db) {
  await db.query(
    `insert into document_versions (document_id, version, content, saved_by, started_at, saved_at)
     select id, version, content, updated_by, updated_at, updated_at from documents d
     where not exists (select 1 from document_versions v where v.document_id = d.id)`,
  );
}

export async function prepareDatabase(db: Db) {
  await migrate(db);
  await seed(db);
  await startHistory(db);
}
