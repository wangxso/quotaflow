import { Database } from 'bun:sqlite';
import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createDatabaseBackup,
  inspectDatabaseBackup,
  restoreDatabaseBackup,
} from './backup';
import { openDatabase } from './db';
import { TaskStore } from './store';

function addTask(store: TaskStore, root: string, id: string): void {
  store.createTask({
    id,
    title: id,
    prompt: id,
    repoPath: root,
    workspacePath: join(root, `worktree-${id}`),
    priority: 0,
    critical: false,
    now: 1,
  });
}

test('creates an integrity-checked SQLite snapshot without changing the source', () => {
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-backup-'));
  const database = join(root, 'state.sqlite');
  const backup = join(root, 'backups', 'state-backup.sqlite');
  const db = openDatabase(database);
  try {
    const store = new TaskStore(db);
    addTask(store, root, 'before');
    const result = createDatabaseBackup(db, database, backup, 1_000);
    expect(result).toMatchObject({
      path: backup,
      schemaVersion: 10,
      integrity: 'ok',
      createdAt: 1_000,
      counts: { tasks: 1 },
    });
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
    if (process.platform !== 'win32') expect(statSync(backup).mode & 0o777).toBe(0o600);
    addTask(store, root, 'after');
    expect(inspectDatabaseBackup(backup).counts.tasks).toBe(1);
    expect(store.listTasks()).toHaveLength(2);
  } finally {
    db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test('restores a validated snapshot and preserves the previous database', () => {
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-restore-'));
  const database = join(root, 'state.sqlite');
  const backup = join(root, 'state-backup.sqlite');
  const db = openDatabase(database);
  let restored = null as ReturnType<typeof restoreDatabaseBackup> | null;
  try {
    const store = new TaskStore(db);
    addTask(store, root, 'before');
    createDatabaseBackup(db, database, backup);
    addTask(store, root, 'after');
  } finally {
    db.close();
  }

  try {
    expect(() => restoreDatabaseBackup(backup, database)).toThrow('requires --force');
    restored = restoreDatabaseBackup(backup, database, { force: true, now: 2_000 });
    expect(restored.backup).toMatchObject({
      path: backup,
      integrity: 'ok',
      counts: { tasks: 1 },
    });
    expect(restored.previousDatabase).not.toBeNull();
    expect(existsSync(restored.previousDatabase!)).toBe(true);
    if (process.platform !== 'win32') expect(statSync(database).mode & 0o777).toBe(0o600);

    const current = openDatabase(database);
    try {
      expect(new TaskStore(current).listTasks().map((task) => task.id)).toEqual(['before']);
    } finally {
      current.close();
    }
    const previous = openDatabase(restored.previousDatabase!);
    try {
      expect(new TaskStore(previous).listTasks().map((task) => task.id).sort()).toEqual(['after', 'before']);
    } finally {
      previous.close();
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test('rejects corrupt backups and existing backup destinations', () => {
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-backup-reject-'));
  const database = join(root, 'state.sqlite');
  const backup = join(root, 'backup.sqlite');
  const corrupt = join(root, 'corrupt.sqlite');
  const unsupported = join(root, 'unsupported.sqlite');
  const db = openDatabase(database);
  try {
    createDatabaseBackup(db, database, backup);
    expect(() => createDatabaseBackup(db, database, backup)).toThrow('already exists');
    writeFileSync(corrupt, 'not a database');
    expect(() => inspectDatabaseBackup(corrupt)).toThrow('not a readable SQLite database');
    const future = new Database(unsupported);
    future.exec(`
      CREATE TABLE tasks (id TEXT);
      CREATE TABLE attempts (id INTEGER);
      CREATE TABLE events (id INTEGER);
      PRAGMA user_version = 11;
    `);
    future.close();
    expect(() => inspectDatabaseBackup(unsupported)).toThrow('Unsupported QuotaFlow backup schema version 11');
  } finally {
    db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
