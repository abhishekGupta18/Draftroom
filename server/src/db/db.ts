import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

/** The only database surface the app uses. Both drivers speak real Postgres SQL. */
export abstract class Db {
  abstract query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  abstract close(): Promise<void>;

  async one<T>(sql: string, params?: unknown[]): Promise<T | undefined> {
    return (await this.query<T>(sql, params))[0];
  }
}

/** Hosted Postgres (Neon in the deployed app). */
class PgDb extends Db {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    super();
    this.pool = new pg.Pool({ connectionString, max: 5 });
    // Serverless Postgres drops idle connections; without a listener that would crash the process.
    this.pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
  }

  async query<T>(sql: string, params: unknown[] = []) {
    return (await this.pool.query(sql, params)).rows as T[];
  }

  close() {
    return this.pool.end();
  }
}

/** Embedded Postgres, so local runs and tests need no database install. */
class PgliteDb extends Db {
  constructor(private readonly pglite: PGlite) {
    super();
  }

  async query<T>(sql: string, params: unknown[] = []) {
    return (await this.pglite.query<T>(sql, params)).rows;
  }

  close() {
    return this.pglite.close();
  }
}

export function connect(databaseUrl = process.env.DATABASE_URL): Db {
  if (databaseUrl) return new PgDb(databaseUrl);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is required in production: local files do not survive a redeploy.');
  }
  mkdirSync('data', { recursive: true });
  return new PgliteDb(new PGlite('data/pglite'));
}

export function connectInMemory(): Db {
  return new PgliteDb(new PGlite());
}
