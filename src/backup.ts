import { Database } from 'bun:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  constants,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { CURRENT_SCHEMA_VERSION } from './db';

export interface DatabaseBackupInspection {
  path: string;
  bytes: number;
  sha256: string;
  schemaVersion: number;
  integrity: 'ok';
  counts: {
    tasks: number;
    attempts: number;
    events: number;
    githubDeliveries: number;
  };
}

export interface DatabaseBackupResult extends DatabaseBackupInspection {
  createdAt: number;
}

export interface DatabaseRestoreResult {
  path: string;
  restoredFrom: string;
  backup: DatabaseBackupInspection;
  previousDatabase: string | null;
}

function regularFile(path: string, label: string): void {
  let stat;
  try {
    stat = lstatSync(path);
  } catch {
    throw new Error(`${label} does not exist: ${path}`);
  }
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(`${label} must be a regular file: ${path}`);
}

function existingRegularFile(path: string, label: string): boolean {
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error(`${label} must be a regular file: ${path}`);
    }
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

function fileHash(path: string): string {
  const hash = createHash('sha256');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const fd = openSync(path, 'r');
  try {
    let offset = 0;
    while (true) {
      const bytesRead = readSync(fd, buffer, 0, buffer.length, offset);
      if (bytesRead === 0) break;
      hash.update(buffer.subarray(0, bytesRead));
      offset += bytesRead;
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

function tableNames(db: Database): Set<string> {
  return new Set(
    db.query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => row.name),
  );
}

function tableCount(db: Database, tables: Set<string>, name: string): number {
  if (!tables.has(name)) return 0;
  return db.query<{ count: number }, []>(`SELECT count(*) AS count FROM ${name}`).get()?.count ?? 0;
}

export function inspectDatabaseBackup(file: string): DatabaseBackupInspection {
  const path = resolve(file);
  regularFile(path, 'Backup');
  const bytes = statSync(path).size;
  let db: Database;
  try {
    db = new Database(path, { readonly: true });
  } catch {
    throw new Error(`Backup is not a readable SQLite database: ${path}`);
  }
  try {
    let integrity: string | undefined;
    try {
      integrity = db.query<{ integrity_check: string }, []>('PRAGMA integrity_check').get()?.integrity_check;
    } catch {
      throw new Error(`Backup is not a readable SQLite database: ${path}`);
    }
    if (integrity !== 'ok') throw new Error(`Backup integrity check failed: ${integrity ?? 'unknown'}`);
    const schemaVersion = db.query<{ user_version: number }, []>('PRAGMA user_version').get()?.user_version ?? 0;
    if (schemaVersion < 1 || schemaVersion > CURRENT_SCHEMA_VERSION) {
      throw new Error(`Unsupported QuotaFlow backup schema version ${schemaVersion}`);
    }
    const tables = tableNames(db);
    if (!tables.has('tasks') || !tables.has('attempts') || !tables.has('events')) {
      throw new Error('Backup is missing required QuotaFlow tables');
    }
    return {
      path,
      bytes,
      sha256: fileHash(path),
      schemaVersion,
      integrity: 'ok',
      counts: {
        tasks: tableCount(db, tables, 'tasks'),
        attempts: tableCount(db, tables, 'attempts'),
        events: tableCount(db, tables, 'events'),
        githubDeliveries: tableCount(db, tables, 'github_deliveries'),
      },
    };
  } finally {
    db.close();
  }
}

function syncFile(path: string): void {
  // Windows FlushFileBuffers requires a writable handle.
  const fd = openSync(path, 'r+');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

export function createDatabaseBackup(
  db: Database,
  databasePath: string,
  outputPath: string,
  now = Date.now(),
): DatabaseBackupResult {
  if (databasePath === ':memory:') throw new Error('In-memory databases cannot be backed up to a file');
  const destination = resolve(outputPath);
  const source = resolve(databasePath);
  if (destination === source) throw new Error('Backup output must differ from the active database');
  if (existingRegularFile(destination, 'Backup output')) {
    throw new Error(`Backup output already exists: ${destination}`);
  }
  mkdirSync(dirname(destination), { recursive: true });
  const temporary = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.tmp`);
  try {
    db.run('VACUUM INTO ?', [temporary]);
    chmodSync(temporary, 0o600);
    syncFile(temporary);
    const inspection = inspectDatabaseBackup(temporary);
    renameSync(temporary, destination);
    return { ...inspection, path: destination, createdAt: now };
  } catch (error) {
    if (existsSync(temporary)) unlinkSync(temporary);
    throw error;
  }
}

function sidecarPath(path: string, suffix: '-wal' | '-shm'): string {
  return `${path}${suffix}`;
}

function restoreTimestamp(now: number): string {
  return new Date(now).toISOString().replaceAll(':', '-').replaceAll('.', '-');
}

export function restoreDatabaseBackup(
  sourcePath: string,
  databasePath: string,
  options: { force?: boolean; now?: number } = {},
): DatabaseRestoreResult {
  if (databasePath === ':memory:') throw new Error('Cannot restore a file backup over an in-memory database');
  const source = resolve(sourcePath);
  const target = resolve(databasePath);
  if (source === target) throw new Error('Backup source and restore target must differ');
  const inspection = inspectDatabaseBackup(source);
  const targetExists = existsSync(target);
  if (targetExists) regularFile(target, 'Restore target');
  if (targetExists && !options.force) {
    throw new Error('Restore requires --force after QuotaFlow services have been stopped');
  }
  if (options.force !== true) {
    throw new Error('Restore requires --force after QuotaFlow services have been stopped');
  }
  regularFile(source, 'Backup');
  if (!targetExists) {
    for (const suffix of ['-wal', '-shm'] as const) {
      const stale = sidecarPath(target, suffix);
      if (existsSync(stale)) throw new Error(`Restore target sidecar exists without its database: ${stale}`);
    }
  }
  mkdirSync(dirname(target), { recursive: true });

  const temporary = join(dirname(target), `.${basename(target)}.${randomUUID()}.restore.tmp`);
  const now = options.now ?? Date.now();
  const previousDatabase = targetExists
    ? `${target}.pre-restore-${restoreTimestamp(now)}-${randomUUID().slice(0, 8)}`
    : null;
  let movedPrevious = false;
  let installed = false;
  const movedSidecars: Array<{ from: string; to: string }> = [];
  try {
    copyFileSync(source, temporary, constants.COPYFILE_EXCL);
    chmodSync(temporary, 0o600);
    syncFile(temporary);
    const copied = inspectDatabaseBackup(temporary);
    if (copied.sha256 !== inspection.sha256) throw new Error('Restore copy checksum did not match the source backup');

    if (previousDatabase) {
      renameSync(target, previousDatabase);
      movedPrevious = true;
      for (const suffix of ['-wal', '-shm'] as const) {
        const from = sidecarPath(target, suffix);
        if (!existsSync(from)) continue;
        regularFile(from, `Database sidecar ${suffix}`);
        const to = sidecarPath(previousDatabase, suffix);
        renameSync(from, to);
        movedSidecars.push({ from, to });
      }
    }

    renameSync(temporary, target);
    installed = true;
    return {
      path: target,
      restoredFrom: source,
      backup: inspection,
      previousDatabase,
    };
  } catch (error) {
    if (installed && existsSync(target)) unlinkSync(target);
    if (movedPrevious && previousDatabase && existsSync(previousDatabase)) renameSync(previousDatabase, target);
    for (const moved of movedSidecars.reverse()) {
      if (existsSync(moved.to)) renameSync(moved.to, moved.from);
    }
    if (existsSync(temporary)) unlinkSync(temporary);
    throw error;
  }
}
