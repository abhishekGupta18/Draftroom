import type { Db } from './db.js';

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
];

export async function migrate(db: Db) {
  for (const statement of STATEMENTS) await db.query(statement);
}
