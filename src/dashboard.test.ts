import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from './db';
import type { QuotaFlowConfig } from './domain';
import { startDashboardServer } from './dashboard';
import { planGitHubActions, type GitHubPullSnapshot } from './github';
import { taskIdForGitHubAction } from './github-materialize';
import { TaskStore } from './store';

function config(): QuotaFlowConfig {
  return {
    version: 1,
    database: ':memory:',
    worktreeRoot: '/tmp/quotaflow-dashboard-worktrees',
    defaultRepo: '/tmp/quotaflow-dashboard-repo',
    routing: { allowedProviders: ['local'] },
    githubWebhook: {
      host: '127.0.0.1',
      port: 8787,
      path: '/github/webhook',
      secretEnv: 'GITHUB_WEBHOOK_SECRET',
      requiredChecks: ['test'],
    },
    githubApp: {
      appId: 123,
      installationId: 456,
      privateKeyPath: '/tmp/not-exposed.pem',
    },
    githubProjects: [
      {
        repository: 'owner/repo',
        repoPath: '/tmp/quotaflow-dashboard-repo',
        branchPrefixes: ['quotaflow/'],
        maxCiRerunsPerHead: 1,
      },
      {
        repository: 'owner/other',
        repoPath: '/tmp/quotaflow-other-repo',
        branchPrefixes: ['quotaflow/'],
      },
    ],
    budgets: [],
    lanes: [{
      id: 'local',
      agent: 'codex',
      model: 'test-model',
      provider: 'local',
      account: 'default',
      priority: 1,
      slots: 1,
      windows: [],
    }],
  };
}

test('dashboard serves a guarded local API, SSE and combined filters', async () => {
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-dashboard-'));
  const workerLogDirectory = join(root, 'dashboard-workers');
  const workerStarts: string[] = [];
  const githubActions: string[] = [];
  const server = startDashboardServer(store, config(), {
    host: '127.0.0.1',
    port: 0,
    workerLogDirectory,
    githubActionHandler: async (input) => {
      githubActions.push(`${input.action}:${input.repository}#${input.pullNumber}@${input.expectedHeadSha}`);
      return {
        status: 'accepted',
        action: input.action,
        repository: input.repository,
        pullNumber: input.pullNumber,
        requestId: input.requestId,
        headSha: input.expectedHeadSha,
        outcome: {
          status: 'succeeded',
          action: input.action,
          actor: input.actor,
          requestId: input.requestId,
          headSha: input.expectedHeadSha,
          httpStatus: 201,
          completedAt: 500,
          result: { reviewId: 9001, reviewState: 'APPROVED' },
          error: null,
        },
        gate: null,
        reviewId: 9001,
        reviewState: 'APPROVED',
      };
    },
    workerStarter: ({ taskId, requestId }) => {
      workerStarts.push(`${taskId}:${requestId}`);
      return { pid: 4242, exited: Promise.resolve(0) };
    },
  });
  try {
    const task = store.createTask({
      id: 'dashboard-task',
      title: 'Inspect dashboard',
      prompt: 'Read-only dashboard fixture',
      repoPath: '/tmp/quotaflow-dashboard-repo',
      workspacePath: '/tmp/quotaflow-dashboard-worktrees/dashboard-task',
      priority: 12,
      now: 100,
    });

    const page = await fetch(new URL('/', server.url));
    expect(page.status).toBe(200);
    expect(page.headers.get('content-security-policy')).toContain("script-src 'self'");
    const pageHtml = await page.text();
    expect(pageHtml).toContain('<html lang="zh-CN">');
    expect(pageHtml).toContain('<title>QuotaFlow 工作台</title>');
    expect(pageHtml).toContain('<span>合并门禁</span>');
    expect(pageHtml).toContain('任务流转');
    expect(pageHtml).toContain('代码合并路径');
    expect(pageHtml).toContain('id="task-phase-filter"');
    expect(pageHtml).toContain('清除历史记录');
    expect(pageHtml).toContain('全部执行通道');
    expect(pageHtml).toContain('最近任务');
    expect(pageHtml).toContain('id="time-filter"');
    expect(pageHtml).toContain('id="task-lane-filter"');
    expect(pageHtml).toContain('id="review-filter"');
    expect(pageHtml).toContain('id="github-action-dialog"');

    const stylesheet = await fetch(new URL('/assets/app.css', server.url));
    expect(stylesheet.headers.get('content-type')).toContain('text/css');
    expect(await stylesheet.text()).toContain('.sidebar-recent');

    const script = await fetch(new URL('/assets/app.js', server.url));
    expect(script.headers.get('content-type')).toContain('text/javascript');
    const scriptText = await script.text();
    expect(scriptText).toContain("$('#sidebar-recents')");
    expect(scriptText).toContain("detailBlock('执行记录'");
    expect(scriptText).toContain('"waiting_quota":"等待额度"');
    expect(scriptText).toContain('"independent_review_missing":"缺少独立审查"');
    expect(scriptText).toContain('"dashboard_worker_exited":"执行进程已退出"');
    expect(scriptText).toContain('quotaflow.dashboard.time');
    expect(scriptText).toContain('quotaflow.dashboard.lane');
    expect(scriptText).toContain('quotaflow.dashboard.review');
    expect(scriptText).toContain("api('/api/github?limit=500')");
    expect(scriptText).toContain("showGithubActionConfirmation(gate, 'approve')");
    expect(scriptText).not.toContain('innerHTML');
    expect(() => new Function(scriptText)).not.toThrow();

    const health = await fetch(new URL('/api/health', server.url));
    expect(await health.json()).toEqual(expect.objectContaining({
      status: 'ok',
      readOnly: false,
      writeActions: ['cancel', 'retry', 'start'],
      githubActions: ['approve', 'merge', 'ready'],
      githubRepositories: ['owner/other', 'owner/repo'],
    }));

    const overview = await fetch(new URL('/api/overview', server.url));
    const overviewBody = await overview.json();
    expect(overviewBody).toMatchObject({
      tasks: { total: 1, activeAttempts: 0 },
      latestEventId: 1,
      recentTasks: [{ id: task.id, title: task.title, status: 'queued', laneIds: [] }],
    });
    expect(overviewBody.tasks.byStatus.queued).toBe(1);
    expect(overviewBody.repositories.map((repository: { repository: string }) => repository.repository))
      .toEqual(['owner/repo', 'owner/other']);

    const tasks = await fetch(new URL('/api/tasks?status=queued', server.url));
    expect(await tasks.json()).toMatchObject({
      items: [{ id: task.id, priority: 12, accessMode: 'write' }],
    });

    const detail = await fetch(new URL(`/api/tasks/${task.id}`, server.url));
    expect(await detail.json()).toMatchObject({
      task: { id: task.id, prompt: 'Read-only dashboard fixture' },
      attempts: [],
      events: [{ kind: 'task_created' }],
      usage: [],
    });

    const other = store.createTask({
      id: 'other-task',
      title: 'Inspect another repository',
      prompt: 'Other repository fixture',
      repoPath: '/tmp/quotaflow-other-repo',
      workspacePath: '/tmp/quotaflow-dashboard-worktrees/other-task',
      now: 200,
    });

    const filteredTasks = await fetch(new URL('/api/tasks?repository=owner%2Frepo', server.url));
    const filteredTaskBody = await filteredTasks.json();
    expect(filteredTaskBody.items.map((item: { id: string }) => item.id)).toEqual([task.id]);
    expect(filteredTaskBody.items[0].repository).toBe('owner/repo');

    const filteredOverview = await fetch(new URL('/api/overview?repository=owner%2Fother', server.url));
    expect(await filteredOverview.json()).toMatchObject({
      tasks: { total: 1, byStatus: { queued: 1 } },
      recentTasks: [{ id: other.id, repository: 'owner/other' }],
    });

    const eventController = new AbortController();
    const eventResponse = await fetch(
      new URL('/api/events/stream?cursor=0&repository=owner%2Frepo', server.url),
      { signal: eventController.signal },
    );
    expect(eventResponse.headers.get('content-type')).toContain('text/event-stream');
    const reader = eventResponse.body!.getReader();
    const decoder = new TextDecoder();
    let eventText = '';
    while (!eventText.includes('event: events')) {
      const timeout = Bun.sleep(2_000).then(() => {
        throw new Error('Timed out waiting for SSE events');
      });
      const chunk = await Promise.race([reader.read(), timeout]);
      if (chunk.done) break;
      eventText += decoder.decode(chunk.value, { stream: true });
    }
    await reader.cancel();
    eventController.abort();
    expect(eventText).toContain('"repository":"owner/repo"');
    expect(eventText).not.toContain('"repository":"owner/other"');

    const configResponse = await fetch(new URL('/api/config', server.url));
    const configText = await configResponse.text();
    expect(configText).toContain('"appId":123');
    expect(configText).not.toContain('privateKeyPath');
    expect(configText).not.toContain('not-exposed.pem');

    const missing = await fetch(new URL('/api/tasks/missing', server.url));
    expect(missing.status).toBe(404);
    const invalidStatus = await fetch(new URL('/api/tasks?status=unknown', server.url));
    expect(invalidStatus.status).toBe(400);
    const invalidLimit = await fetch(new URL('/api/github?limit=bad', server.url));
    expect(invalidLimit.status).toBe(400);
    expect(await invalidLimit.json()).toEqual({ error: 'invalid_query' });
    const method = await fetch(new URL('/api/tasks', server.url), { method: 'PUT' });
    expect(method.status).toBe(405);

    const sessionResponse = await fetch(new URL('/api/session', server.url));
    expect(sessionResponse.status).toBe(200);
    const sessionCookie = sessionResponse.headers.get('set-cookie');
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Strict');
    const session = await sessionResponse.json() as { csrfToken: string };
    expect(session.csrfToken).toHaveLength(64);
    expect((session as { actions: string[] }).actions).toEqual(['cancel', 'retry', 'start']);
    expect((session as { githubActions: string[] }).githubActions).toEqual(['approve', 'merge', 'ready']);
    expect((session as { githubRepositories: string[] }).githubRepositories)
      .toEqual(['owner/other', 'owner/repo']);
    const cookie = sessionCookie!.split(';')[0]!;
    const action = async (
      taskId: string,
      requestId: string,
      overrides: {
        action?: string;
        confirmTaskId?: string;
        origin?: string;
        csrf?: string;
        cookie?: string;
      } = {},
    ) => fetch(new URL(`/api/tasks/${taskId}/actions`, server.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: overrides.origin ?? server.url.origin,
        cookie: overrides.cookie ?? cookie,
        'x-quotaflow-csrf': overrides.csrf ?? session.csrfToken,
      },
      body: JSON.stringify({
        action: overrides.action ?? 'cancel',
        confirmTaskId: overrides.confirmTaskId ?? taskId,
        requestId,
      }),
    });

    const unauthorized = await fetch(new URL(`/api/tasks/${task.id}/actions`, server.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: server.url.origin,
      },
      body: JSON.stringify({ action: 'cancel', confirmTaskId: task.id, requestId: 'request-no-session' }),
    });
    expect(unauthorized.status).toBe(401);
    const badCsrf = await action(task.id, 'request-bad-csrf', { csrf: 'b'.repeat(64) });
    expect(badCsrf.status).toBe(403);
    expect(await badCsrf.json()).toEqual({ error: 'csrf_rejected' });
    const badOrigin = await action(task.id, 'request-bad-origin', { origin: 'https://example.test' });
    expect(badOrigin.status).toBe(403);
    expect(await badOrigin.json()).toEqual({ error: 'origin_rejected' });
    const badConfirmation = await action(task.id, 'request-bad-confirm', { confirmTaskId: 'other-task' });
    expect(badConfirmation.status).toBe(403);
    expect(await badConfirmation.json()).toEqual({ error: 'confirmation_rejected' });

    const githubBody = {
      action: 'approve',
      repository: 'owner/repo',
      pullNumber: 141,
      expectedHeadSha: 'abc4c5b618ae5a0b0d0e3f5790f44d69be2bff48',
      confirmTarget: 'owner/repo#141@abc4c5b618ae5a0b0d0e3f5790f44d69be2bff48',
      requestId: 'request-github-approve-1',
    };
    const githubUnauthorized = await fetch(new URL('/api/github/actions', server.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: server.url.origin,
      },
      body: JSON.stringify(githubBody),
    });
    expect(githubUnauthorized.status).toBe(401);
    const githubBadCsrf = await fetch(new URL('/api/github/actions', server.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: server.url.origin,
        cookie,
        'x-quotaflow-csrf': 'b'.repeat(64),
      },
      body: JSON.stringify(githubBody),
    });
    expect(githubBadCsrf.status).toBe(403);
    const githubAction = await fetch(new URL('/api/github/actions', server.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: server.url.origin,
        cookie,
        'x-quotaflow-csrf': session.csrfToken,
      },
      body: JSON.stringify(githubBody),
    });
    expect(githubAction.status).toBe(202);
    expect(await githubAction.json()).toMatchObject({
      status: 'accepted',
      action: 'approve',
      reviewId: 9001,
      outcome: { status: 'succeeded' },
    });
    expect(githubActions).toEqual([
      'approve:owner/repo#141@abc4c5b618ae5a0b0d0e3f5790f44d69be2bff48',
    ]);
    const badGithubConfirmation = await fetch(new URL('/api/github/actions', server.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: server.url.origin,
        cookie,
        'x-quotaflow-csrf': session.csrfToken,
      },
      body: JSON.stringify({ ...githubBody, confirmTarget: 'owner/repo#141@wrong' }),
    });
    expect(badGithubConfirmation.status).toBe(403);
    expect(await badGithubConfirmation.json()).toMatchObject({ error: 'confirmation_rejected' });

    const cancelled = await action(task.id, 'request-cancel-1');
    expect(cancelled.status).toBe(202);
    expect(await cancelled.json()).toMatchObject({
      status: 'accepted',
      action: 'cancel',
      task: { id: task.id, status: 'cancelled' },
    });
    const replayed = await action(task.id, 'request-cancel-1');
    expect(replayed.status).toBe(200);
    expect(await replayed.json()).toMatchObject({
      status: 'replayed',
      task: { id: task.id, status: 'cancelled' },
    });
    expect(store.events(task.id).filter((event) => event.kind === 'dashboard_action')).toHaveLength(1);

    const started = await action(other.id, 'request-start-1', {
      action: 'start',
      confirmTaskId: other.id,
    });
    expect(started.status).toBe(202);
    expect(await started.json()).toMatchObject({
      status: 'accepted',
      action: 'start',
      workerPid: 4242,
      task: { id: other.id, status: 'queued' },
    });
    expect(workerStarts).toEqual([`${other.id}:request-start-1`]);
    const startReplay = await action(other.id, 'request-start-1', {
      action: 'start',
      confirmTaskId: other.id,
    });
    expect(startReplay.status).toBe(200);
    expect(await startReplay.json()).toMatchObject({
      status: 'replayed',
      action: 'start',
      workerPid: null,
    });
    expect(workerStarts).toHaveLength(1);
    await Bun.sleep(0);
    expect(store.events(other.id).map((event) => event.kind))
      .toEqual(expect.arrayContaining(['dashboard_worker_started', 'dashboard_worker_exited']));

    mkdirSync(workerLogDirectory, { recursive: true });
    writeFileSync(
      join(workerLogDirectory, 'request-start-1.log'),
      '\x1b[31mstarting token=supersecret\x1b[0m\n{"secret":"json-secret"}\nready\n',
      { mode: 0o600 },
    );
    writeFileSync(join(workerLogDirectory, 'unrelated-request.log'), 'not associated\n');
    const workerDetail = await fetch(new URL(`/api/tasks/${other.id}`, server.url));
    const workerDetailBody = await workerDetail.json();
    expect(workerDetailBody.workerRuns).toEqual([
      expect.objectContaining({
        requestId: 'request-start-1',
        state: 'exited',
        pid: 4242,
        exitCode: 0,
        logAvailable: true,
      }),
    ]);
    const workerLog = await fetch(new URL(
      `/api/tasks/${other.id}/workers/request-start-1/log`,
      server.url,
    ));
    expect(workerLog.status).toBe(200);
    const workerLogBody = await workerLog.json() as { text: string; bytes: number };
    expect(workerLogBody.bytes).toBeGreaterThan(0);
    expect(workerLogBody.text).toContain('starting token=[REDACTED]');
    expect(workerLogBody.text).toContain('"secret":"[REDACTED]"');
    expect(workerLogBody.text).not.toContain('supersecret');
    expect(workerLogBody.text).not.toContain('\x1b');
    const unrelatedLog = await fetch(new URL(
      `/api/tasks/${other.id}/workers/unrelated-request/log`,
      server.url,
    ));
    expect(unrelatedLog.status).toBe(404);
    expect(await unrelatedLog.json()).toEqual({ error: 'worker_log_not_found' });

    store.block(other.id, 'fixture_blocked', 300);
    const retried = await action(other.id, 'request-retry-1', {
      action: 'retry',
      confirmTaskId: other.id,
    });
    expect(retried.status).toBe(202);
    expect(await retried.json()).toMatchObject({
      status: 'accepted',
      action: 'retry',
      task: { id: other.id, status: 'queued' },
    });
  } finally {
    server.stop(true);
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('dashboard creates worker and reviewer tasks in configured repositories without starting them', async () => {
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  const settings = config();
  const server = startDashboardServer(store, settings, { port: 0 });
  try {
    const session = await fetch(new URL('/api/session', server.url));
    const { csrfToken } = await session.json();
    const path = new URL('/api/tasks', server.url);
    const fields = {
      requestId: 'create-review-fixture',
      repository: 'owner/repo',
      title: ' 核对改动 ',
      prompt: '检查提交与测试结果',
      accessMode: 'read_only',
    };
    const create = (body: unknown, csrf: string = csrfToken) => fetch(path, {
      method: 'POST',
      headers: {
        origin: server.url.origin,
        cookie: session.headers.get('set-cookie')!.split(';')[0]!,
        'content-type': 'application/json',
        'x-quotaflow-csrf': csrf,
      },
      body: JSON.stringify(body),
    });
    expect((await create(fields, '')).status).toBe(403);
    expect((await create({ ...fields, repository: '/tmp/arbitrary' })).status).toBe(403);
    expect((await create({ ...fields, accessMode: 'coordinator' })).status).toBe(400);
    expect((await create({ ...fields, title: ' ' })).status).toBe(400);
    const responses = await Promise.all([create(fields), create(fields)]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
    const [first, second] = await Promise.all(responses.map((response) => response.json()));
    expect(first.task.id).toBe(second.task.id);
    expect(first.task).toMatchObject({ title: '核对改动', repository: 'owner/repo', accessMode: 'read_only', status: 'queued' });
    const task = store.getTask(first.task.id);
    expect(task.workspacePath).toBe(join(settings.worktreeRoot, task.id));
    expect(store.events(task.id)).toMatchObject([{ kind: 'task_created', detail: { source: 'dashboard' } }]);
    const worker = await create({ ...fields, requestId: 'create-worker-fixture', accessMode: 'write' });
    expect(worker.status).toBe(201);
    expect((await worker.json()).task.accessMode).toBe('write');
    expect(store.listTasks()).toHaveLength(2);
    expect(store.activeAttempts()).toHaveLength(0);
  } finally {
    server.stop(true);
    db.close();
  }
});

test('dashboard reports actual task stages and links planned work to the same commit', async () => {
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  const settings = config();
  const server = startDashboardServer(store, settings, { port: 0 });
  const read = async (path: string) => {
    const response = await fetch(new URL(path, server.url));
    expect(response.status).toBe(200);
    return response.json();
  };
  try {
    const makeTask = (id: string) => store.createTask({
      id, title: id, prompt: id, repoPath: settings.defaultRepo!,
      workspacePath: join(settings.worktreeRoot, id), now: 100,
    });
    const task = makeTask('workflow-task');
    const path = '/api/tasks/' + task.id;
    expect(await read('/api/tasks')).toMatchObject({ items: [{ id: task.id, workflowPhase: 'queue' }] });
    expect(store.reserve(task.id, [], 100)).toBeNull();
    expect(await read(path)).toMatchObject({ workflowPhase: 'schedule', task: { status: 'waiting_quota' } });

    const lane = {
      ...settings.lanes[0]!,
      windows: [{ key: 'test', remaining: 3, reserve: 0, observedAt: 100, resetAt: 10_000 }],
    };
    const first = store.reserve(task.id, [lane], 1100)!;
    expect(await read(path)).toMatchObject({ workflowPhase: 'execute', task: { status: 'running' } });
    store.beginCheckpoint(first.attempt.id, 'fixture', 0, 1200);
    expect(await read(path)).toMatchObject({ workflowPhase: 'result', task: { status: 'running' } });
    store.settle(first.attempt.id, 'a'.repeat(40), 'completed', 'fixture', 0, 1300);
    expect(await read(path)).toMatchObject({ workflowPhase: 'result', task: { status: 'completed' } });

    const blocked = makeTask('workflow-blocked');
    const second = store.reserve(blocked.id, [lane], 1400)!;
    store.block(blocked.id, 'process_stop_unverified', 1500, { attemptId: second.attempt.id });
    expect(await read('/api/tasks/' + blocked.id)).toMatchObject({
      workflowPhase: 'execute', task: { status: 'blocked' }, attempts: [{ id: second.attempt.id, stage: 'running' }],
    });

    const headSha = 'b'.repeat(40);
    const snapshot: GitHubPullSnapshot = {
      repository: 'owner/repo', number: 18, state: 'open', draft: false, mergeable: 'mergeable',
      authorLogin: 'author', baseRef: 'main', headRef: 'quotaflow/fixture', baseSha: 'c'.repeat(40), headSha,
      checks: [{ name: 'test', status: 'completed', conclusion: 'success', headSha, startedAt: null, completedAt: null }],
      reviews: [],
    };
    const { gate } = store.ingestGitHubGate({ snapshot, deliveryId: 'workflow-review', eventType: 'pull_request' });
    const action = planGitHubActions(gate.evaluation).actions[0]!;
    expect(action.kind).toBe('independent_review');
    const related = makeTask(taskIdForGitHubAction(action.actionKey));
    const newerHead = 'd'.repeat(40);
    store.ingestGitHubGate({
      snapshot: { ...snapshot, headSha: newerHead, checks: [{ ...snapshot.checks[0]!, headSha: newerHead }] },
      deliveryId: 'workflow-new-head', eventType: 'pull_request',
    });
    store.ingestGitHubGate({
      snapshot: { ...snapshot, state: 'closed', number: 19 }, deliveryId: 'workflow-closed', eventType: 'pull_request',
    });
    const github = await read('/api/github');
    expect(github.gates).toEqual(expect.arrayContaining([
      expect.objectContaining({ pullNumber: 18, headSha, nextActions: [{ kind: 'independent_review', reasonCodes: ['independent_review_missing'], taskId: related.id }] }),
      expect.objectContaining({ pullNumber: 18, headSha: newerHead, nextActions: [{ kind: 'independent_review', reasonCodes: ['independent_review_missing'], taskId: null }] }),
      expect.objectContaining({ pullNumber: 19, nextActions: [] }),
    ]));
  } finally {
    server.stop(true);
    db.close();
  }
});

test('dashboard clears only the confirmed task history and preserves execution accounting', async () => {
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  const settings = config();
  const budget = { account: 'default', unit: 'fixture', limit: 5, reserve: 0, windowMs: 60_000, holdPerAttempt: 1 };
  settings.budgets = [budget];
  const server = startDashboardServer(store, settings, { port: 0 });
  const now = Date.now();
  const read = async (path: string) => {
    const response = await fetch(new URL(path, server.url));
    expect(response.status).toBe(200);
    return response.json();
  };
  try {
    const make = (id: string, repoPath = settings.defaultRepo!) => store.createTask({
      id, title: id, repoPath, workspacePath: join(settings.worktreeRoot, id), now,
    });
    const cancelled = store.cancel(make('cancelled-fixture').id, now);
    const other = store.cancel(make('other-fixture', '/tmp/quotaflow-other-repo').id, now);
    const waiting = make('queued-fixture');
    const completed = make('completed-fixture');
    const lane = { ...settings.lanes[0]!, windows: [{ key: 'test', remaining: 5, reserve: 0, observedAt: now, resetAt: now + 60_000 }] };
    const first = store.reserve(completed.id, [lane], now, [budget])!;
    const checkpoint = 'a'.repeat(40);
    store.settle(first.attempt.id, checkpoint, 'completed', 'fixture', 0, now);
    const active = make('active-fixture');
    store.reserve(active.id, [lane], now, [budget]);

    const session = await fetch(new URL('/api/session', server.url));
    const credentials = await session.json();
    expect(credentials.historyClear).toBe(true);
    const headers = {
      origin: server.url.origin,
      cookie: session.headers.get('set-cookie')!.split(';')[0]!,
      'content-type': 'application/json',
      'x-quotaflow-csrf': credentials.csrfToken,
    };
    const clear = (body: unknown, overrides?: Record<string, string>) => fetch(new URL('/api/task-history', server.url), {
      method: 'POST', headers: { ...headers, ...overrides }, body: JSON.stringify(body),
    });
    const scope = { scope: 'cancelled', repository: 'owner/repo' };
    const previewPath = '/api/task-history?' + new URLSearchParams(scope);
    const initial = await read(previewPath);
    expect(initial.count).toBe(1);
    const request = { ...scope, previewToken: initial.previewToken, requestId: 'history-request-one' };
    expect((await clear(request, { origin: 'http://other.test' })).status).toBe(403);
    expect((await clear(request, { 'x-quotaflow-csrf': '' })).status).toBe(403);
    expect((await clear({ ...request, previewToken: '' })).status).toBe(403);

    const late = store.cancel(make('late-fixture').id, now);
    const stale = await clear(request);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: 'history_changed' });
    expect((await read(previewPath)).count).toBe(2);

    const beforeClear = store.latestEventId();
    const updated = { ...request, previewToken: (await read(previewPath)).previewToken };
    const requests = [updated, { ...updated, requestId: 'history-request-two' }];
    const results = await Promise.all(requests.map((item) => clear(item)));
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    const winner = results.findIndex((result) => result.ok);
    expect(await results[winner]!.json()).toEqual({ count: 2, replayed: false });
    expect(await (await clear(requests[winner]!)).json()).toEqual({ count: 2, replayed: true });
    const reused = await clear({ ...requests[winner], scope: 'all' });
    expect(reused.status).toBe(409);
    expect(await reused.json()).toEqual({ error: 'history_request_conflict' });
    expect((await read(previewPath)).count).toBe(0);
    expect((await read('/api/tasks?status=cancelled')).items.map((task: { id: string }) => task.id)).toEqual([other.id]);
    expect(store.events(cancelled.id).filter((event) => event.kind === 'dashboard_history_cleared')).toHaveLength(1);
    expect(store.getTask(late.id).status).toBe('cancelled');

    store.recordDashboardWorkerEvent({ taskId: cancelled.id, requestId: 'fixture-worker', outcome: 'exited', exitCode: 0, now });
    const events = await fetch(new URL('/api/events/stream?cursor=' + beforeClear, server.url));
    const reader = events.body!.getReader();
    let stream = '';
    try {
      while (!stream.includes('event: events')) {
        const chunk = await reader.read();
        if (chunk.done) break;
        stream += new TextDecoder().decode(chunk.value);
      }
    } finally {
      await reader.cancel();
    }
    expect(stream).toContain('"kind":"dashboard_history_cleared"');
    expect(stream).toContain('"task":null');
    expect(stream).not.toContain('dashboard_worker_exited');

    const budgetBefore = store.budgetStatus([budget], now);
    const attemptBefore = store.attempts(completed.id);
    const all = await read('/api/task-history?scope=all');
    expect(all.count).toBe(2);
    expect(await (await clear({ scope: 'all', repository: null, previewToken: all.previewToken, requestId: 'history-finished' })).json())
      .toEqual({ count: 2, replayed: false });
    const visible = (await read('/api/tasks')).items.map((task: { id: string }) => task.id).sort();
    expect(visible).toEqual([active.id, waiting.id]);
    const overview = await read('/api/overview');
    expect(overview.tasks).toMatchObject({ total: 2, activeAttempts: 1, byStatus: { completed: 0, cancelled: 0 } });
    expect(overview.recentEvents.every((event: { taskId: string }) => visible.includes(event.taskId))).toBe(true);
    expect(store.getTask(completed.id).checkpoint).toBe(checkpoint);
    expect(store.attempts(completed.id)).toEqual(attemptBefore);
    expect(store.budgetStatus([budget], now)).toEqual(budgetBefore);
  } finally {
    server.stop(true);
    db.close();
  }
});

test('dashboard refuses non-loopback binding', () => {
  const db = openDatabase(':memory:');
  const store = new TaskStore(db);
  try {
    expect(() => startDashboardServer(store, config(), { host: '0.0.0.0', port: 0 }))
      .toThrow('loopback');
  } finally {
    db.close();
  }
});
