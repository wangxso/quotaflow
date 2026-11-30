import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDashboardServer } from './dashboard';
import { openDatabase } from './db';
import type { LaneConfig, QuotaFlowConfig, Task } from './domain';
import { createMagpieQuotaReader } from './magpie-quota';
import { TaskStore } from './store';
import { runOnce } from './worker';
import { parseWorkflowAnswer } from './workflow-chat';
import { currentCommit, worktreeGit } from './worktree';

test('only structured planning answers with supported roles can create a draft', () => {
  expect(parseWorkflowAnswer('正在工作')).toBeNull();
  expect(parseWorkflowAnswer(JSON.stringify({
    kind: 'plan', reply: '发布', title: '发布', steps: [{ role: 'publish', title: '发布', prompt: '发布分支' }],
  }))).toBeNull();
  expect(parseWorkflowAnswer('```json\n{"kind":"question","reply":"如何验收？"}\n```'))
    .toEqual({ reply: '如何验收？' });
});

test('workflow planning, implementation and review use their assigned channels and share the checkpoint', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'quotaflow-chat-'));
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  const stop = new AbortController();
  worktreeGit(repo, ['init', '--quiet']);
  writeFileSync(join(repo, 'settings.txt'), 'original\n');
  worktreeGit(repo, ['add', 'settings.txt']);
  worktreeGit(repo, ['commit', '--quiet', '-m', 'base']);
  const base = currentCommit(repo);
  const now = Date.now();
  let remaining = 0;
  const magpie = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch(request) {
      expect(new URL(request.url).pathname).toBe('/v1/magpie/quotas');
      return Response.json({ data: [{
        provider: 'opencode-go', readAt: new Date().toISOString(),
        windows: [
          { name: '5 hours', remaining: 100 },
          { name: '7 days', remaining, resetsAt: new Date(now + 60_000).toISOString() },
        ],
      }] });
    },
  });
  const planner: LaneConfig = {
    id: 'planner', agent: 'codex', model: 'opencode-go/plan-model', provider: 'magpie', account: 'fixture', slots: 1, priority: 1,
    baseUrl: new URL('/v1', magpie.url).href, windows: [], magpieQuota: { provider: 'opencode-go', reservePercent: 0 },
  };
  const writer: LaneConfig = {
    id: 'writer', agent: 'codex', model: 'work-model', provider: 'local', account: 'fixture', slots: 1, priority: 20,
    windows: [{ key: 'test', remaining: 30, reserve: 0, observedAt: now, resetAt: now + 60_000 }],
    command: ['fixture-write'],
  };
  const reviewer: LaneConfig = {
    id: 'reviewer', agent: 'opencode', model: 'review-model', provider: 'local', account: 'fixture', slots: 1, priority: 40,
    windows: writer.windows,
  };
  const config: QuotaFlowConfig = {
    version: 1, database: ':memory:', worktreeRoot: join(repo, 'worktrees'), defaultRepo: repo,
    routing: { allowedProviders: ['local', 'magpie'], roleLanes: { coordinator: 'planner', worker: 'writer', reviewer: 'reviewer' } },
    lanes: [writer, planner, reviewer],
  };
  const runs: Task[] = [];
  const launchErrors: unknown[] = [];
  const jobs: Promise<number>[] = [];
  const server = startDashboardServer(store, config, {
    port: 0, workflowSignal: stop.signal,
    readMagpieQuotas: createMagpieQuotaReader(0),
    workerStarter: ({ taskId }) => {
      const exited = runOnce(store, config, (lane) => ({
        id: lane.id, supportsReadOnly: !lane.command?.length,
        async run(context) {
          runs.push(context.task);
          if (context.task.id.startsWith('qf-chat-')) {
            return {
              status: 'completed', reason: 'fixture', tests: 'not_run', activeProcesses: 0,
              output: JSON.stringify({ kind: 'question', reply: '希望如何验收？' }),
            };
          }
          if (context.task.id.startsWith('qf-turn-')) {
            expect(context.task.prompt).toContain('重启后仍保留');
            return {
              status: 'completed', reason: 'fixture', tests: 'not_run', activeProcesses: 0,
              output: JSON.stringify({
                kind: 'plan', reply: '先实现，再只读复核。', title: '修复设置保存',
                steps: [
                  { role: 'worker', title: '实现并测试', prompt: '保存设置后重启并验证。' },
                  { role: 'reviewer', title: '复核变化', prompt: '检查实现与验收结果。' },
                ],
              }),
            };
          }
          if (context.task.accessMode === 'write') {
            writeFileSync(join(context.workspacePath, 'settings.txt'), 'updated\n');
            return { status: 'completed', reason: 'fixture', tests: 'passed', activeProcesses: 0, output: '保存测试通过。' };
          }
          expect(context.task.prompt).toContain('保存测试通过。');
          expect(context.task.checkpoint).not.toBe(base);
          expect(currentCommit(context.workspacePath)).toBe(context.task.checkpoint);
          expect(readFileSync(join(context.workspacePath, 'settings.txt'), 'utf8')).toBe('updated\n');
          return { status: 'completed', reason: 'fixture', tests: 'passed', activeProcesses: 0, output: '只读复核完成。' };
        },
      }), Date.now, { taskId }).then(() => 0, (error) => { launchErrors.push(error); return 1; });
      jobs.push(exited);
      return { pid: process.pid, exited };
    },
  });
  const read = async (path: string) => (await fetch(new URL(path, server.url))).json();
  try {
    const session = await fetch(new URL('/api/session', server.url));
    const headers = new Headers({
      origin: server.url.origin,
      'content-type': 'application/json',
      'x-quotaflow-csrf': (await session.json()).csrfToken,
    });
    headers.set('cookie', session.headers.get('set-cookie')!.split(';')[0]!);
    const post = (body: unknown, path = '/api/workflows') =>
      fetch(new URL(path, server.url), { method: 'POST', headers, body: JSON.stringify(body) });
    const ask = { action: 'message', repository: repo, message: '修复设置保存', requestId: 'fixture-chat-first' };
    const received = await post(ask);
    expect(received.status).toBe(202);
    const id: string = (await received.json()).id;
    const replay = await post(ask);
    expect((await replay.json()).id).toBe(id);
    const detail = '/api/workflows/' + id;
    async function waitFor(status: string) {
      const until = Date.now() + 8000;
      while (Date.now() < until) {
        const current = await read(detail);
        if (current.status === status) return current;
        await Bun.sleep(30);
      }
      throw new Error('Missing workflow status ' + status + ' (' + (await read(detail)).status + ')');
    }
    await waitFor('waiting_quota');
    expect(runs).toEqual([]);
    expect((await read('/api/budgets')).lanes.find((lane: LaneConfig) => lane.id === 'planner')?.magpieQuota).toMatchObject({ reason: 'quota' });
    expect((await read('/api/workflows')).hasQuotaObservation).toBe(true);
    remaining = 0.5;
    const clarification = await waitFor('needs_input');
    expect(clarification.turns).toMatchObject([{ id, reply: '希望如何验收？' }]);
    expect(clarification.draft).toBeNull();
    const answered = await post({ ...ask, id, expectedTurnId: id, message: '重启后仍保留', requestId: 'fixture-chat-answer' });
    expect(answered.status).toBe(202);
    const ready = await waitFor('ready');
    expect(ready.turns).toHaveLength(2);
    expect(runs.every((task) => task.accessMode === 'read_only')).toBe(true);
    expect(store.attempts(id)[0]).toMatchObject({ laneId: 'planner', agent: 'codex', model: 'opencode-go/plan-model' });
    expect(store.attempts(ready.turns[1].id)[0]?.laneId).toBe('planner');
    expect((await post({ action: 'confirm', id, token: 'a'.repeat(64) })).status).toBe(409);
    expect((await read(detail)).steps).toHaveLength(0);
    const confirm = { action: 'confirm', id, token: ready.draft.token };
    expect((await post(confirm)).status).toBe(202);
    expect((await post(confirm)).status).toBe(202);
    const completed = await waitFor('completed');
    expect(completed).toMatchObject({ completedSteps: 2, stepCount: 2, confirmed: true });
    expect(runs.map((task) => task.accessMode)).toEqual(['read_only', 'read_only', 'write', 'read_only']);
    expect(launchErrors).toEqual([]);
    const [implementation, review] = completed.steps.map(({ taskId }: { taskId: string }) => store.getTask(taskId));
    expect(implementation.checkpoint).toBe(review.checkpoint);
    expect(store.attempts(implementation.id)[0]).toMatchObject({ laneId: 'writer', agent: 'codex', model: 'work-model' });
    expect(store.attempts(review.id)[0]).toMatchObject({ laneId: 'reviewer', agent: 'opencode', model: 'review-model' });
    expect(await read('/api/tasks/' + review.id)).toMatchObject({
      task: { role: 'reviewer' }, assignedLane: { id: 'reviewer', agent: 'opencode', model: 'review-model' },
    });
    expect(store.events(id).filter((event) => event.kind === 'workflow_plan_confirmed')).toHaveLength(1);

    const preview = await read('/api/task-history?scope=all');
    expect(preview.count).toBe(4);
    expect((await post({
      scope: 'all', repository: null, previewToken: preview.previewToken, requestId: 'fixture-clear-history',
    }, '/api/task-history')).status).toBe(200);
    expect((await read('/api/workflows')).items).toEqual([]);
    expect(store.listTasks()).toHaveLength(4);
  } finally {
    stop.abort();
    await Promise.all(jobs);
    server.stop(true);
    magpie.stop(true);
    db.close();
    rmSync(repo, { recursive: true, force: true });
  }
}, 16_000);
