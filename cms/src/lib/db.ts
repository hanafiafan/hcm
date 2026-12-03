import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

export type DbDialect = 'sqlite' | 'postgres';

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
  };
}

let dialect: DbDialect | null = null;
let sqliteInstance: SqliteDb | null = null;
let pgPool: Pool | null = null;
let initialized = false;
let initPromise: Promise<void> | null = null;

function toPgPlaceholders(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

export function getDialect(): DbDialect {
  if (!dialect) {
    const dbUrl = process.env.DATABASE_URL?.trim();
    dialect = dbUrl && /^postgres(ql)?:\/\//i.test(dbUrl) ? 'postgres' : 'sqlite';
  }
  return dialect;
}

async function getSqlite(): Promise<SqliteDb> {
  if (sqliteInstance) return sqliteInstance;
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH || './data/cms.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  sqliteInstance = db as unknown as SqliteDb;
  return sqliteInstance;
}

function getPgPool(): Pool {
  if (pgPool) return pgPool;
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  return pgPool;
}

export async function dbAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ensureDb();
  if (getDialect() === 'postgres') {
    const res = await getPgPool().query(toPgPlaceholders(sql), params);
    return res.rows as T[];
  }
  const db = await getSqlite();
  return db.prepare(sql).all(...(params as never[])) as T[];
}

export async function dbGet<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  await ensureDb();
  if (getDialect() === 'postgres') {
    const res = await getPgPool().query(toPgPlaceholders(sql), params);
    return (res.rows[0] as T) ?? undefined;
  }
  const db = await getSqlite();
  return (db.prepare(sql).get(...(params as never[])) as T) ?? undefined;
}

export async function dbRun(sql: string, params: unknown[] = []): Promise<void> {
  await ensureDb();
  if (getDialect() === 'postgres') {
    await getPgPool().query(toPgPlaceholders(sql), params);
    return;
  }
  const db = await getSqlite();
  db.prepare(sql).run(...(params as never[]));
}

export async function withTransaction<T>(fn: (run: (sql: string, params?: unknown[]) => Promise<void>) => Promise<T>): Promise<T> {
  await ensureDb();
  if (getDialect() === 'postgres') {
    const client = await getPgPool().connect();
    try {
      await client.query('BEGIN');
      const res = await fn(async (sql, params = []) => {
        await client.query(toPgPlaceholders(sql), params);
      });
      await client.query('COMMIT');
      return res;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
  const db = await getSqlite();
  db.exec('BEGIN');
  try {
    const res = await fn(async (sql, params = []) => {
      db.prepare(sql).run(...(params as never[]));
    });
    db.exec('COMMIT');
    return res;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

async function createSchema(): Promise<void> {
  if (getDialect() === 'postgres') {
    const pool = getPgPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pages (
        slug TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        lang TEXT NOT NULL DEFAULT 'id',
        category TEXT NOT NULL DEFAULT 'umum',
        status TEXT NOT NULL DEFAULT 'published',
        meta_json TEXT NOT NULL,
        html_content TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL DEFAULT 'system'
      );
      CREATE TABLE IF NOT EXISTS page_revisions (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL REFERENCES pages(slug) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        meta_json TEXT NOT NULL,
        html_content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );
      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT '',
        contact TEXT NOT NULL DEFAULT '',
        services TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        source_page TEXT NOT NULL DEFAULT 'kontak',
        status TEXT NOT NULL DEFAULT 'baru',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS analytics_events (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        path TEXT NOT NULL,
        page_title TEXT NOT NULL DEFAULT '',
        referrer TEXT NOT NULL DEFAULT '',
        utm_source TEXT NOT NULL DEFAULT '',
        utm_medium TEXT NOT NULL DEFAULT '',
        utm_campaign TEXT NOT NULL DEFAULT '',
        device TEXT NOT NULL DEFAULT 'desktop',
        browser TEXT NOT NULL DEFAULT '',
        session_id TEXT NOT NULL DEFAULT '',
        meta_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at);
      CREATE INDEX IF NOT EXISTS idx_analytics_type ON analytics_events(event_type);
    `);
  } else {
    const db = await getSqlite();
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pages (
        slug TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        lang TEXT NOT NULL DEFAULT 'id',
        category TEXT NOT NULL DEFAULT 'umum',
        status TEXT NOT NULL DEFAULT 'published',
        meta_json TEXT NOT NULL,
        html_content TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL DEFAULT 'system'
      );
      CREATE TABLE IF NOT EXISTS page_revisions (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL REFERENCES pages(slug) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        meta_json TEXT NOT NULL,
        html_content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );
      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT '',
        contact TEXT NOT NULL DEFAULT '',
        services TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        source_page TEXT NOT NULL DEFAULT 'kontak',
        status TEXT NOT NULL DEFAULT 'baru',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS analytics_events (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        path TEXT NOT NULL,
        page_title TEXT NOT NULL DEFAULT '',
        referrer TEXT NOT NULL DEFAULT '',
        utm_source TEXT NOT NULL DEFAULT '',
        utm_medium TEXT NOT NULL DEFAULT '',
        utm_campaign TEXT NOT NULL DEFAULT '',
        device TEXT NOT NULL DEFAULT 'desktop',
        browser TEXT NOT NULL DEFAULT '',
        session_id TEXT NOT NULL DEFAULT '',
        meta_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at);
      CREATE INDEX IF NOT EXISTS idx_analytics_type ON analytics_events(event_type);
    `);
  }
}

export async function ensureDb(): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      await createSchema();
      initialized = true;
      const { seedIfEmpty } = await import('./seed.ts');
      await seedIfEmpty();
    })();
  }
  await initPromise;
}
