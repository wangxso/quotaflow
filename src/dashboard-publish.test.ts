import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDashboardPublisher } from './dashboard-publish';
import { openDatabase } from './db';
import type { QuotaFlowConfig } from './domain';
import { TaskStore } from './store';
import { worktreeGit } from './worktree';

test('publication confirms the account and exact checkpoint and reuses a previously created pull request', async () => {
  const repoPath = mkdtempSync(join(tmpdir(), 'quotaflow-publisher-'));
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  try {
    const git = (...args: string[]) => worktreeGit(repoPath, args);
    git('init', '--quiet');
    writeFileSync(join(repoPath, 'settings.txt'), 'base\n');
    git('add', 'settings.txt');
    git('commit', '--quiet', '-m', 'base');
    const initial = git('rev-parse', 'HEAD');
    writeFileSync(join(repoPath, 'settings.txt'), 'updated\n');
    git('commit', '--quiet', '-am', 'change');
    const head = git('rev-parse', 'HEAD');
    const lane = {
      id: 'test', agent: 'codex' as const, model: 'fixture', provider: 'local' as const, account: 'test',
      priority: 1, slots: 1, windows: [{ key: 'test', remaining: 10, reserve: 0, observedAt: 1, resetAt: 100_000 }],
    };
    const project = { repository: 'owner/repo', repoPath, branchPrefixes: ['quotaflow/'] };
    const config: QuotaFlowConfig = {
      version: 1, database: ':memory:', worktreeRoot: join(repoPath, 'worktrees'), lanes: [lane],
      routing: { allowedProviders: ['local'] }, githubProjects: [project],
    };
    const complete = (id: string, eventDetail?: Record<string, unknown>) => {
      const task = store.createTask({ id, title: 'Fix settings', repoPath, workspacePath: join(config.worktreeRoot, id), eventDetail, now: 1 });
      const attempt = store.reserve(task.id, [lane], 2)!;
      return store.settle(attempt.attempt.id, head, 'completed', 'fixture', 0, 3);
    };
    const task = complete('settings');
    let branchTip: string | null = null;
    let pull: Record<string, unknown> | null = null;
    let creates = 0;
    let account = 'operator';
    const pushes: Array<{ branch: string; head: string; previous: string | null }> = [];
    const publisher = createDashboardPublisher({
      store, config, token: async () => 'fixture-token',
      push: async ({ branch, head, previous }) => {
        pushes.push({ branch, head, previous });
        branchTip = head;
      },
      fetcher: async (input, init) => {
        const url = new URL(String(input));
        const path = url.pathname;
        if (path === '/user') return Response.json({ type: 'User', login: account });
        if (path === '/repos/owner/repo') return Response.json({ default_branch: 'main' });
        if (path === '/repos/owner/repo/git/ref/heads/quotaflow/settings') {
          return branchTip ? Response.json({ object: { sha: branchTip } }) : new Response(null, { status: 404 });
        }
        if (path === '/repos/owner/repo/pulls/42') {
          return Response.json({
            number: 42, state: 'open', head: { ref: 'quotaflow/existing', sha: branchTip, repo: { full_name: 'owner/repo' } },
            base: { ref: 'main' },
          });
        }
        if (path === '/repos/owner/repo/pulls') {
          if (init?.method === 'POST') {
            expect(JSON.parse(String(init.body))).toMatchObject({ head: 'quotaflow/settings', base: 'main', draft: false });
            creates++;
            pull = { number: 41, state: 'open', head: { ref: 'quotaflow/settings', sha: branchTip, repo: { full_name: 'owner/repo' } }, base: { ref: 'main' } };
            return Response.json(pull);
          }
          return Response.json(pull ? [pull] : []);
        }
        throw new Error('Unexpected GitHub request ' + path);
      },
    });

    const preview = await publisher.preview(task);
    expect(preview.target).toBe('owner/repo:quotaflow/settings@' + head);
    await expect(publisher.publish(task, { ...preview, target: 'other-target' }, 'publish-first')).rejects.toMatchObject({ code: 'confirmation_rejected' });
    account = 'other-operator';
    await expect(publisher.publish(task, preview, 'publish-first')).rejects.toMatchObject({ code: 'confirmation_rejected' });
    expect(pushes).toHaveLength(0);
    account = 'operator';
    expect((await publisher.publish(task, preview, 'publish-first')).pullNumber).toBe(41);
    expect((await publisher.publish(task, preview, 'publish-first')).pullNumber).toBe(41);
    expect(creates).toBe(1);
    expect(pushes).toEqual([{ branch: 'quotaflow/settings', head, previous: null }]);
    expect(store.events(task.id).filter((event) => event.kind === 'dashboard_published')).toHaveLength(1);

    const repair = complete('repair', { source: 'github_action_plan', pullNumber: 42, headSha: initial });
    branchTip = initial;
    const repairPreview = await publisher.preview(repair);
    branchTip = 'a'.repeat(40);
    await expect(publisher.publish(repair, repairPreview, 'publish-repair')).rejects.toMatchObject({ code: 'head_sha_changed' });
    expect(pushes).toHaveLength(1);
    branchTip = initial;
    expect((await publisher.publish(repair, repairPreview, 'publish-repair')).pullNumber).toBe(42);
    expect(pushes[1]).toEqual({ branch: 'quotaflow/existing', head, previous: initial });
    expect(creates).toBe(1);
    const manualRepair = complete('manual-repair', { source: 'github_pr', repository: 'owner/repo', pullNumber: 42, headSha: initial });
    expect(await publisher.preview(manualRepair)).toMatchObject({ pullNumber: 42, branch: 'quotaflow/existing', head });
  } finally {
    db.close();
    rmSync(repoPath, { recursive: true, force: true });
  }
});
