import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JSONContent } from '@tiptap/core';
import type { User } from '../auth/auth.controller.js';
import { Db } from '../db/db.js';
import { EMPTY_CONTENT, parseContent } from './content.js';

export type ShareRole = 'viewer' | 'editor';
export type Role = ShareRole | 'owner';

interface DocumentSummary {
  id: string;
  title: string;
  role: Role;
  owner: User;
  updatedAt: Date;
  updatedBy: string;
  sharedWith: number;
}

interface DocumentDetail extends DocumentSummary {
  content: JSONContent;
  version: number;
}

interface VersionSummary {
  version: number;
  savedBy: User;
  savedAt: Date;
  restoredFrom: number | null;
}

const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };

/**
 * One row per document the user can reach, with their role on it.
 * Every read goes through this query, so access is decided in a single place.
 */
const ACCESSIBLE_DOCUMENTS = `
  select d.id, d.title, d.content, d.version,
         d.updated_at as "updatedAt",
         editor.name as "updatedBy",
         case when d.owner_id = $1 then 'owner' else mine.role end as role,
         json_build_object('id', owner.id, 'name', owner.name, 'email', owner.email, 'color', owner.color) as owner,
         (select count(*)::int from document_shares s where s.document_id = d.id) as "sharedWith"
  from documents d
  join users owner on owner.id = d.owner_id
  join users editor on editor.id = d.updated_by
  left join document_shares mine on mine.document_id = d.id and mine.user_id = $1
  where (d.owner_id = $1 or mine.user_id is not null)`;

/**
 * Updates the document and its history in one statement, so they cannot drift apart.
 *
 * Nothing is written unless the document is still at the version the caller loaded.
 * Autosave runs every few seconds, so one person's saves within ten minutes share a
 * history entry. The original document and restored versions always keep their own.
 */
const SAVE_WITH_HISTORY = `
  with saved as (
    update documents set content = $1, version = version + 1, updated_at = now(), updated_by = $2
    where id = $3 and version = $4
    returning id, version, content, updated_by, updated_at
  ), merged as (
    update document_versions v set version = saved.version, content = saved.content, saved_at = saved.updated_at
    from saved
    where v.document_id = saved.id
      and v.version = (select max(version) from document_versions where document_id = saved.id)
      and v.saved_by = saved.updated_by
      and v.started_at > now() - interval '10 minutes'
      and v.version > 1 and v.restored_from is null and $5::int is null
    returning v.version
  ), added as (
    insert into document_versions (document_id, version, content, saved_by, restored_from)
    select id, version, content, updated_by, $5::int from saved
    where not exists (select 1 from merged)
  )
  select version, updated_at as "updatedAt" from saved`;

@Injectable()
export class DocumentsService {
  constructor(private readonly db: Db) {}

  async list(userId: string) {
    const documents = await this.db.query<DocumentSummary>(
      `select id, title, role, owner, "updatedAt", "updatedBy", "sharedWith"
       from (${ACCESSIBLE_DOCUMENTS}) accessible order by "updatedAt" desc`,
      [userId],
    );
    return {
      owned: documents.filter((document) => document.role === 'owner'),
      shared: documents.filter((document) => document.role !== 'owner'),
    };
  }

  async create(userId: string, title = 'Untitled document', content: JSONContent = EMPTY_CONTENT) {
    const row = await this.db.one<{ id: string }>(
      `with created as (
         insert into documents (owner_id, title, content, updated_by) values ($1, $2, $3, $1)
         returning id, version, content, updated_by
       ), history as (
         insert into document_versions (document_id, version, content, saved_by) select * from created
       )
       select id from created`,
      [userId, title, JSON.stringify(content)],
    );
    return this.get(userId, row!.id);
  }

  /** Loads a document if the user has at least the given role on it. */
  async get(userId: string, id: string, atLeast: Role = 'viewer'): Promise<DocumentDetail> {
    const document = await this.db.one<DocumentDetail>(`${ACCESSIBLE_DOCUMENTS} and d.id = $2`, [userId, id]);
    // Same answer for "missing" and "not yours", so ids cannot be probed.
    if (!document) throw new NotFoundException('This document does not exist or has not been shared with you.');
    if (RANK[document.role] < RANK[atLeast]) {
      throw new ForbiddenException(
        atLeast === 'owner' ? 'Only the owner can do that.' : 'You have view-only access to this document.',
      );
    }
    return document;
  }

  async rename(userId: string, id: string, title: string) {
    await this.get(userId, id, 'editor');
    await this.db.query('update documents set title = $1, updated_at = now(), updated_by = $2 where id = $3', [
      title,
      userId,
      id,
    ]);
    return { title };
  }

  async saveContent(userId: string, id: string, content: unknown, baseVersion: number) {
    await this.get(userId, id, 'editor');
    let valid: JSONContent;
    try {
      valid = parseContent(content);
    } catch {
      throw new BadRequestException('The document contains formatting this editor does not support.');
    }

    return this.write(userId, id, valid, baseVersion);
  }

  /** History can hold text that was later removed, so it is for people who can edit. */
  async listVersions(userId: string, id: string) {
    await this.get(userId, id, 'editor');
    return this.db.query<VersionSummary>(
      `select v.version, v.saved_at as "savedAt", v.restored_from as "restoredFrom",
              json_build_object('id', u.id, 'name', u.name, 'email', u.email, 'color', u.color) as "savedBy"
       from document_versions v join users u on u.id = v.saved_by
       where v.document_id = $1 order by v.version desc`,
      [id],
    );
  }

  async getVersion(userId: string, id: string, version: number) {
    await this.get(userId, id, 'editor');
    const found = await this.db.one<{ content: JSONContent }>(
      'select content from document_versions where document_id = $1 and version = $2',
      [id, version],
    );
    if (!found) throw new NotFoundException('That version is no longer in the history. Open the history again.');
    return found;
  }

  /** Restoring saves the old content as a new version, so the restore itself can be undone. */
  async restoreVersion(userId: string, id: string, version: number, baseVersion: number) {
    const { content } = await this.getVersion(userId, id, version);
    await this.write(userId, id, content, baseVersion, version);
    return this.get(userId, id);
  }

  /**
   * Writes only if nobody has saved since the caller loaded the document.
   * The version check lives in the UPDATE itself, so two simultaneous saves cannot both win.
   */
  private async write(
    userId: string,
    id: string,
    content: JSONContent,
    baseVersion: number,
    restoredFrom: number | null = null,
  ) {
    const saved = await this.db.one<{ version: number; updatedAt: Date }>(SAVE_WITH_HISTORY, [
      JSON.stringify(content),
      userId,
      id,
      baseVersion,
      restoredFrom,
    ]);
    if (saved) return saved;

    const current = await this.get(userId, id);
    throw new ConflictException({
      message: `${current.updatedBy} saved a newer version of this document.`,
      currentVersion: current.version,
    });
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id, 'owner');
    await this.db.query('delete from documents where id = $1', [id]);
  }

  async listShares(userId: string, id: string) {
    await this.get(userId, id);
    return this.db.query<User & { role: ShareRole }>(
      `select u.id, u.name, u.email, u.color, s.role
       from document_shares s join users u on u.id = s.user_id
       where s.document_id = $1 order by u.name`,
      [id],
    );
  }

  /** Grants access, or changes the role of someone who already has it. */
  async share(userId: string, id: string, email: string, role: ShareRole) {
    const document = await this.get(userId, id, 'owner');
    const invitee = await this.db.one<User>('select id from users where lower(email) = lower($1)', [email]);
    if (!invitee) throw new NotFoundException(`No one with the email ${email} has an account.`);
    if (invitee.id === document.owner.id) throw new BadRequestException('You already own this document.');
    await this.db.query(
      `insert into document_shares (document_id, user_id, role) values ($1, $2, $3)
       on conflict (document_id, user_id) do update set role = excluded.role`,
      [id, invitee.id, role],
    );
    return this.listShares(userId, id);
  }

  /** The owner can remove anyone; everyone else can only remove themselves. */
  async unshare(userId: string, id: string, targetUserId: string) {
    await this.get(userId, id, targetUserId === userId ? 'viewer' : 'owner');
    await this.db.query('delete from document_shares where document_id = $1 and user_id = $2', [id, targetUserId]);
  }
}
