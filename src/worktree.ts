import { execFile, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const runGit = promisify(execFile);

function gitEnvironment(index?: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith('GIT_')) env[key] = value;
  }
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
  if (index) env.GIT_INDEX_FILE = index;
  return env;
}

function gitArguments(cwd: string, args: string[]): string[] {
  return [
    '-c', 'core.autocrlf=false',
    '-c', 'user.name=QuotaFlow',
    '-c', 'user.email=phase1@localhost',
    '-C', cwd,
    ...args,
  ];
}

function git(cwd: string, args: string[], index?: string): string {
  const result = spawnSync('git', gitArguments(cwd, args), {
    env: gitEnvironment(index),
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim() || result.stdout.trim()}`);
  }
  return args.includes('-z') ? result.stdout : result.stdout.trim();
}

function gitOrNull(cwd: string, args: string[]): string | null {
  try {
    return git(cwd, args);
  } catch {
    return null;
  }
}

export function commitExists(repoPath: string, revision: string): boolean {
  return gitOrNull(resolve(repoPath), ['cat-file', '-e', `${revision}^{commit}`]) !== null;
}

export function currentCommit(repoPath: string): string | null {
  return gitOrNull(resolve(repoPath), ['rev-parse', 'HEAD']);
}

export function checkpointChanges(repoPath: string, revision: string): { text: string; truncated: boolean } {
  if (!/^[0-9a-f]{40}$/i.test(revision)) throw new Error('Invalid checkpoint revision');
  const options = ['show', '--format=', '--no-ext-diff', '--no-textconv', '--no-color'];
  const patch = gitOrNull(resolve(repoPath), [...options, '--stat', '--patch', revision, '--']);
  const text = patch ?? git(resolve(repoPath), [...options, '--stat', revision, '--']);
  const limit = 65_536;
  return { text: text.slice(0, limit), truncated: patch === null || text.length > limit };
}

export async function fetchGitHubCommits(repoPath: string, remote: string, revisions: string[]): Promise<void> {
  const repo = resolve(repoPath);
  if (!/^[A-Za-z0-9._-]+$/.test(remote) || remote.startsWith('-')) {
    throw new Error(`Invalid Git remote name ${remote}`);
  }
  const unique = [...new Set(revisions)];
  for (const revision of unique) {
    if (!/^[0-9a-f]{40}$/i.test(revision)) throw new Error(`Invalid Git commit ${revision}`);
  }
  const missing = unique.filter((revision) => !commitExists(repo, revision));
  if (!missing.length) return;
  await runGit('git', gitArguments(repo, ['fetch', '--no-tags', '--no-write-fetch-head', remote, ...missing]), {
    env: { ...gitEnvironment(), GIT_TERMINAL_PROMPT: '0' }, timeout: 45_000, maxBuffer: 65_536, windowsHide: true,
  });
  for (const revision of missing) {
    if (!commitExists(repo, revision)) throw new Error(`Fetched commit ${revision} is not available`);
  }
}

export class ReadOnlyWorkspaceViolationError extends Error {}

export function verifyReadOnlyWorkspace(repoPath: string, expectedCommit: string | null): void {
  const workspace = resolve(repoPath);
  const head = currentCommit(workspace);
  if (expectedCommit && head !== expectedCommit) {
    throw new ReadOnlyWorkspaceViolationError(
      `Read-only workspace HEAD changed from ${expectedCommit} to ${head ?? 'unknown'}`,
    );
  }
  const changed = git(workspace, ['status', '--porcelain', '-z']).split('\0').filter(Boolean);
  if (changed.length > 0) {
    throw new ReadOnlyWorkspaceViolationError(
      `Read-only workspace was modified: ${changed.slice(0, 20).join(', ')}`,
    );
  }
}

export function ensureWorktree(repoPath: string, workspacePath: string, base = 'HEAD'): string {
  const repo = resolve(repoPath);
  const workspace = resolve(workspacePath);
  if (existsSync(workspace)) {
    if (!lstatSync(workspace).isDirectory()) {
      throw new Error(`Workspace path is not a directory: ${workspace}`);
    }
    const root = gitOrNull(workspace, ['rev-parse', '--show-toplevel']);
    if (root && realpathSync(root) === realpathSync(workspace)) return workspace;
    throw new Error(`Workspace path already exists and is not a Git worktree: ${workspace}`);
  }
  mkdirSync(dirname(workspace), { recursive: true });
  git(repo, ['worktree', 'add', '--detach', workspace, base]);
  return workspace;
}

function workingTree(workspace: string, directory: string): string {
  const paths = git(workspace, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    .filter(Boolean);
  for (const path of paths) {
    const fullPath = join(workspace, path);
    if (existsSync(fullPath) && !lstatSync(fullPath).isFile()) {
      throw new Error(`Checkpoint path is not a regular file: ${path}`);
    }
  }
  const temp = mkdtempSync(join(directory, 'index-'));
  const index = join(temp, 'index');
  try {
    git(workspace, ['read-tree', 'HEAD'], index);
    git(workspace, ['add', '-A', '.'], index);
    return git(workspace, ['write-tree'], index);
  } finally {
    rmSync(index, { force: true });
    rmSync(`${index}.lock`, { force: true });
    rmSync(temp, { recursive: true, force: true });
  }
}

export interface CheckpointProtection {
  checkpoint: string;
  paths: string[];
}

export class ProtectedPathsChangedError extends Error {
  constructor(readonly paths: string[]) {
    super(`Protected paths changed since the handoff checkpoint: ${paths.join(', ')}`);
  }
}

function checkProtectedTree(workspace: string, tree: string, protection: CheckpointProtection) {
  const paths = git(workspace, [
    '--literal-pathspecs', 'diff', '--no-ext-diff', '--no-renames', '--name-only', '-z',
    protection.checkpoint, tree, '--', ...protection.paths,
  ]).split('\0').filter(Boolean);
  if (paths.length) throw new ProtectedPathsChangedError(paths);
}

export function verifyProtectedPaths(workspace: string, directory: string, protection: CheckpointProtection): void {
  mkdirSync(directory, { recursive: true });
  checkProtectedTree(workspace, workingTree(workspace, directory), protection);
}

export function checkpoint(
  workspacePath: string, directory: string, taskId: string, attemptId: number, protection?: CheckpointProtection,
): string {
  const workspace = resolve(workspacePath);
  const checkpointRoot = resolve(directory);
  mkdirSync(checkpointRoot, { recursive: true });
  const base = git(workspace, ['rev-parse', 'HEAD']);
  const tree = workingTree(workspace, checkpointRoot);
  if (protection) checkProtectedTree(workspace, tree, protection);
  const ref = `refs/quotaflow/attempts/${taskId}/${attemptId}`;
  const existing = gitOrNull(workspace, ['rev-parse', '--verify', '--quiet', ref]);
  if (existing) {
    const existingTree = git(workspace, ['rev-parse', `${existing}^{tree}`]);
    if (existingTree !== tree) throw new Error(`Existing checkpoint ${ref} disagrees with the workspace`);
    return existing;
  }
  const snapshot = git(workspace, ['commit-tree', tree, '-p', base, '-m', `QuotaFlow attempt ${attemptId}`]);
  try {
    git(workspace, ['update-ref', ref, snapshot, '0'.repeat(base.length)]);
    return snapshot;
  } catch (error) {
    const concurrent = gitOrNull(workspace, ['rev-parse', '--verify', '--quiet', ref]);
    if (concurrent && git(workspace, ['rev-parse', `${concurrent}^{tree}`]) === tree) return concurrent;
    throw error;
  }
}

export function restoreCheckpoint(repoPath: string, workspacePath: string, checkpointSha: string): string {
  const workspace = resolve(workspacePath);
  if (existsSync(workspace)) throw new Error(`Restore path already exists: ${workspace}`);
  git(resolve(repoPath), ['worktree', 'add', '--detach', workspace, checkpointSha]);
  return workspace;
}

export function worktreeGit(workspacePath: string, args: string[]): string {
  return git(resolve(workspacePath), args);
}
