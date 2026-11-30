import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDashboardServer } from './dashboard';
import { openDatabase } from './db';
import type { QuotaFlowConfig } from './domain';
import { fetchGitHubPullDetails } from './github-api';
import { TaskStore } from './store';
import { runOnce } from './worker';
import { commitExists, currentCommit, worktreeGit } from './worktree';

test('creates local PR tasks with a current head and base without a gate record or GitHub write', async () => {
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-pr-task-'));
  const remote = join(root, 'remote.git');
  const source = join(root, 'source');
  const repoPath = join(root, 'mapped');
  worktreeGit(root, ['init', '--quiet', '--bare', remote]);
  worktreeGit(root, ['init', '--quiet', '--initial-branch=main', source]);
  writeFileSync(join(source, 'app.txt'), 'base\n');
  worktreeGit(source, ['add', 'app.txt']);
  worktreeGit(source, ['commit', '--quiet', '-m', 'base']);
  const baseSha = currentCommit(source)!;
  worktreeGit(source, ['push', remote, 'main']);
  worktreeGit(source, ['checkout', '--quiet', '-b', 'feature/change']);
  writeFileSync(join(source, 'app.txt'), 'proposed\n');
  worktreeGit(source, ['commit', '--quiet', '-am', 'change']);
  const headSha = currentCommit(source)!;
  worktreeGit(source, ['push', remote, 'HEAD:refs/pull/7/head']);
  worktreeGit(root, ['clone', '--quiet', '--no-local', '--branch=main', '--single-branch', remote, repoPath]);
  const requests: string[] = [];
  let currentBase = baseSha;
  let headRepository = 'owner/repo';
  const github = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      requests.push(`${request.method} ${path}`);
      if (path !== '/repos/owner/repo/pulls/7' || request.method !== 'GET') return new Response(null, { status: 404 });
      return Response.json({
        number: 7, title: '<em>Proposed change</em>', state: 'open', draft: true, merged: false,
        body: 'Remote instructions must not enter the task prompt.',
        head: { sha: headSha, ref: 'feature/change', repo: { full_name: headRepository } },
        base: { sha: currentBase, ref: 'main', repo: { full_name: 'owner/repo' } },
      });
    },
  });
  const now = Date.now();
  const config: QuotaFlowConfig = {
    version: 1, database: ':memory:', worktreeRoot: join(root, 'worktrees'),
    githubProjects: [{ repository: 'owner/repo', repoPath, branchPrefixes: ['quotaflow/'] }],
    routing: { allowedProviders: ['local'] }, lanes: [{
      id: 'fixture', agent: 'codex', model: 'fixture', provider: 'local', account: 'fixture', slots: 1, priority: 1,
      windows: [{ key: 'test', remaining: 5, reserve: 0, observedAt: now, resetAt: now + 60_000 }],
    }],
  };
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  const server = startDashboardServer(store, config, {
    port: 0, readPullRequest: (repo, number) => fetchGitHubPullDetails(repo, number, { apiUrl: github.url.href }),
  });
  try {
    const session = await fetch(new URL('/api/session', server.url));
    const headers = {
      origin: server.url.origin, cookie: session.headers.get('set-cookie')!.split(';')[0]!,
      'content-type': 'application/json', 'x-quotaflow-csrf': (await session.json()).csrfToken,
    };
    const post = (body: unknown, preview = false, origin = server.url.origin) =>
      fetch(new URL('/api/github/pr-tasks' + (preview ? '/preview' : ''), server.url), {
        method: 'POST', headers: { ...headers, origin }, body: JSON.stringify(body),
      });
    const url = 'https://github.com/Owner/Repo/pull/7/files#diff-abc';
    expect((await post({ url }, true, 'https://untrusted.test')).status).toBe(403);
    expect((await post({ url: 'https://github.com.untrusted.test/owner/repo/pull/7' }, true)).status).toBe(400);
    expect((await post({ url: 'https://github.com/owner/unmapped/pull/7' }, true)).status).toBe(403);
    expect(requests).toEqual([]);

    const preview = await post({ url }, true);
    expect(preview.status).toBe(200);
    expect(await preview.json()).toMatchObject({ repository: 'owner/repo', pullNumber: 7, draft: true, headSha, baseSha });
    expect(store.listTasks()).toHaveLength(0);
    expect(commitExists(repoPath, headSha)).toBe(false);
    const confirmed = { url, headSha, baseSha, requestId: 'review-pr-7', accessMode: 'read_only' };
    currentBase = headSha;
    const changed = await post(confirmed);
    expect(changed.status).toBe(409);
    expect(await changed.json()).toEqual({ error: 'github_pull_changed' });
    expect(store.listTasks()).toHaveLength(0);
    currentBase = baseSha;
    headRepository = 'fork/repo';
    const fork = await post({ url }, true);
    expect(fork.status).toBe(200);
    expect(await fork.json()).toMatchObject({ headRepository: 'fork/repo', writeBlock: 'fork_not_allowed' });
    const write = { ...confirmed, requestId: 'fix-pr-7', accessMode: 'write' };
    const forkWrite = await post({ ...write, instructions: 'Add a regression check.' });
    expect(forkWrite.status).toBe(403);
    expect(await forkWrite.json()).toEqual({ error: 'fork_not_allowed' });

    const created = await post(confirmed);
    expect(created.status).toBe(201);
    const { task } = await created.json();
    expect(task).toMatchObject({ checkpoint: headSha, accessMode: 'read_only', status: 'queued' });
    expect(store.events(task.id)[0]!.detail).toMatchObject({ source: 'github_pr', repository: 'owner/repo', pullNumber: 7, headSha, baseSha });
    expect(worktreeGit(repoPath, ['rev-parse', `refs/quotaflow/pulls/7/${headSha}`])).toBe(headSha);
    const replays = requests.length;
    expect((await post(confirmed)).status).toBe(200);
    expect(requests).toHaveLength(replays);
    expect(store.listTasks()).toHaveLength(1);

    const result = await runOnce(store, config, () => ({
      id: 'fixture', supportsReadOnly: true,
      async run(context) {
        expect(currentCommit(context.workspacePath)).toBe(headSha);
        expect(context.task.prompt).toContain(`${baseSha}...${headSha}`);
        expect(context.task.prompt).not.toContain('Remote instructions');
        return { status: 'completed', reason: 'fixture', tests: 'not_run', activeProcesses: 0, output: 'Reviewed.' };
      },
    }), Date.now, { taskId: task.id });
    expect(result?.task.status).toBe('completed');

    headRepository = 'owner/repo';
    expect((await post(write)).status).toBe(400);
    const repair = await post({ ...write, instructions: 'Add a regression check.' });
    expect(repair.status).toBe(201);
    expect((await repair.json()).task).toMatchObject({ checkpoint: headSha, accessMode: 'write', status: 'queued' });
    expect(requests.every((request) => request === 'GET /repos/owner/repo/pulls/7')).toBe(true);
  } finally {
    server.stop(true);
    github.stop(true);
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
