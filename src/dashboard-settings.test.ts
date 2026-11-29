import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from './config';
import { createDashboardSettings } from './dashboard-settings';
import { startDashboardServer } from './dashboard';
import { openDatabase } from './db';
import { TaskStore } from './store';

test('dashboard saves validated settings through the local session and hot-loads the new project mapping', async () => {
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-settings-'));
  const file = join(root, 'config.json');
  const raw = {
    version: 1, database: 'state.sqlite', worktreeRoot: 'trees', defaultRepo: 'original',
    routing: { allowedProviders: ['local'] },
    lanes: [{
      id: 'fixture', agent: 'codex', provider: 'local', model: 'fixture', account: 'default',
      priority: 8, slots: 1, command: ['runner', 'private-command-fixture'],
      baseUrl: 'https://provider.test/v1?key=private-endpoint-fixture',
      windows: [{ key: 'day', remaining: null, reserve: 0, observedAt: 0, resetAt: 0, extra: 'window-option' }],
    }],
    githubApp: { appId: 123, installationId: 456, privateKeyPath: 'private-key-fixture.pem', apiUrl: 'https://private-api-fixture.test' },
    githubWebhook: {
      host: '127.0.0.1', port: 8787, path: '/github/webhook', secretEnv: 'HOOK_SIGNATURE',
      requiredChecks: ['verify'],
    },
    extra: 'top-level-option',
  };
  writeFileSync(file, JSON.stringify(raw));
  const startup = loadConfig(file);
  const settings = createDashboardSettings(file, startup);
  const db = openDatabase(':memory:');
  const server = startDashboardServer(new TaskStore(db), startup, {
    port: 0,
    settings,
    configure: (config) => config.githubApproval?.allowBotApprovals
      ? { githubActionHandler: async () => { throw new Error('Unexpected fixture GitHub write'); } }
      : {},
  });
  const read = async (path: string) => (await fetch(new URL(path, server.url))).json();
  try {
    const session = await fetch(new URL('/api/session', server.url));
    const { csrfToken } = await session.json();
    const sessionCookie = session.headers.get('set-cookie')!.split(';')[0]!;
    const post = (data: unknown, origin = server.url.origin, csrf = csrfToken) =>
      fetch(new URL('/api/settings', server.url), {
        method: 'POST',
        headers: {
          origin,
          cookie: sessionCookie,
          'content-type': 'application/json',
          'x-quotaflow-csrf': csrf,
        },
        body: JSON.stringify(data),
      });
    const initial = await read('/api/settings');
    const output = JSON.stringify(initial);
    expect(output).not.toContain('private-command-fixture');
    expect(output).not.toContain('private-endpoint-fixture');
    expect(output).not.toContain('private-key-fixture');
    expect(output).not.toContain('private-api-fixture');
    expect(initial.execution.items[0]).toMatchObject({ hasEndpoint: true, hasCommand: true });
    expect(initial.github.app).toEqual({ appId: 123, installationId: 456, hasPrivateKey: true });
    const change = {
      revision: initial.revision,
      section: 'projects',
      values: {
        defaultRepo: 'new-project',
        items: [{ repository: 'owner/repo', repoPath: 'new-project', branchPrefixes: ['quotaflow/'], remote: 'origin' }],
      },
    };
    expect((await post(change, 'http://untrusted.test')).status).toBe(403);
    expect((await post(change, server.url.origin, 'wrong')).status).toBe(403);
    expect((await post({ ...change, values: { ...change.values, items: [{ repository: 'broken' }] } })).status).toBe(400);
    expect(readFileSync(file, 'utf8')).toBe(JSON.stringify(raw));
    const edited = await post(change);
    expect(edited.status).toBe(200);
    const project = await edited.json();
    expect(project.revision).not.toBe(initial.revision);
    expect(await read('/api/config')).toMatchObject({
      defaultTaskRepository: 'owner/repo',
      taskRepositories: ['owner/repo'],
    });
    expect((await post(change)).status).toBe(409);

    const updatedLane = { ...initial.execution.items[0], slots: 3 };
    const roles = { worker: 'fixture', coordinator: 'reader', reviewer: 'reader' };
    const reader = {
      id: 'reader', agent: 'opencode', provider: 'local', model: 'review-model', account: 'reader',
      priority: 10, slots: 1, windows: [],
    };
    const execution = {
      revision: project.revision,
      section: 'execution',
      values: { allowedProviders: ['local'], allowMagpie: false, roleLanes: roles, items: [updatedLane, reader] },
    };
    const invalidEndpoint = await post({
      ...execution, values: { ...execution.values, items: [{ ...updatedLane, endpoint: 'https://user:pass@provider.test/v1' }] },
    });
    expect(await invalidEndpoint.json()).toEqual({ error: 'settings_endpoint' });
    expect((await post({ ...execution, values: { ...execution.values, roleLanes: { reviewer: 'fixture' } } })).status).toBe(400);
    expect((await post({ ...execution, values: { ...execution.values, roleLanes: { coordinator: 'missing' } } })).status).toBe(400);
    const changedLane = await post(execution);
    expect(changedLane.status).toBe(200);
    expect(settings.current().routing.roleLanes).toEqual(roles);
    expect((await read('/api/budgets')).lanes[0].slots).toBe(3);
    const onDisk = JSON.parse(readFileSync(file, 'utf8'));
    expect(onDisk.extra).toBe('top-level-option');
    expect(onDisk.lanes[0].command).toEqual(raw.lanes[0]!.command);
    expect(onDisk.lanes[0].baseUrl).toBe(raw.lanes[0]!.baseUrl);
    expect(onDisk.lanes[0].windows[0].extra).toBe('window-option');

    const github = {
      revision: (await changedLane.json()).revision,
      section: 'github',
      values: {
        allowBotApprovals: true,
        app: { appId: 123, installationId: 456, privateKeyPath: '' },
        webhook: { ...initial.github.webhook, requiredChecks: ['build', 'verify'] },
      },
    };
    const changedChecks = await post(github);
    expect(changedChecks.status).toBe(200);
    const result = await changedChecks.json();
    expect(result.webhookRestartRequired).toBe(false);
    expect(await read('/api/health')).toMatchObject({ githubRepositories: ['owner/repo'], githubActions: ['approve', 'merge', 'ready'] });
    expect(JSON.parse(readFileSync(file, 'utf8')).githubApp).toEqual(raw.githubApp);

    const changedListener = await post({
      ...github, revision: result.revision,
      values: { ...github.values, webhook: { ...github.values.webhook, port: 9000 } },
    });
    expect((await changedListener.json()).webhookRestartRequired).toBe(true);
  } finally {
    server.stop(true);
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('settings enable live Magpie quota and restore the stored manual windows on disable', async () => {
  const root = mkdtempSync(join(tmpdir(), 'quotaflow-auto-quota-'));
  const file = join(root, 'config.json');
  const gateway = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch: () => Response.json({ data: [{
      provider: 'opencode-go', user: 'fixture-private-account', readAt: new Date().toISOString(),
      windows: [{ name: '5 hours', remaining: 25 }],
    }] }),
  });
  const windows = [{ key: '5h', remaining: null, reserve: 2, observedAt: 0, resetAt: 0 }];
  writeFileSync(file, JSON.stringify({
    version: 1, database: 'state.sqlite', worktreeRoot: 'trees',
    routing: { allowedProviders: ['magpie'], routedModelApproval: { allowed: true, approvedBy: 'test', approvedAt: 'test' } },
    lanes: [{
      id: 'magpie', agent: 'codex', provider: 'magpie', model: 'opencode-go/fixture', account: 'default',
      priority: 8, slots: 1, baseUrl: new URL('/v1', gateway.url).href, windows,
    }],
  }));
  const startup = loadConfig(file);
  const db = openDatabase(':memory:');
  const server = startDashboardServer(new TaskStore(db), startup, { port: 0, settings: createDashboardSettings(file, startup) });
  const read = async (path: string) => (await fetch(new URL(path, server.url))).json();
  try {
    const session = await fetch(new URL('/api/session', server.url));
    const { csrfToken } = await session.json();
    const cookie = session.headers.get('set-cookie')!.split(';')[0]!;
    const initial = await read('/api/settings');
    const save = (revision: string, magpieQuota: unknown) => fetch(new URL('/api/settings', server.url), {
      method: 'POST',
      headers: { origin: server.url.origin, cookie, 'content-type': 'application/json', 'x-quotaflow-csrf': csrfToken },
      body: JSON.stringify({
        section: 'execution', revision,
        values: { ...initial.execution, items: [{ ...initial.execution.items[0], magpieQuota }] },
      }),
    });
    expect((await save(initial.revision, { provider: 'opencode-go', reservePercent: 101 })).status).toBe(400);
    const enabled = await save(initial.revision, { provider: 'opencode-go', reservePercent: 3 });
    expect(enabled.status).toBe(200);
    const saved = await enabled.json();
    expect(saved.execution.items[0].magpieQuota).toEqual({ provider: 'opencode-go', reservePercent: 3 });
    const live = await read('/api/budgets');
    expect(live.lanes[0].magpieQuota).toMatchObject({ reason: null, windows: [{ name: '5 hours', remainingPercent: 25, resetAt: null }] });
    expect(JSON.stringify(live)).not.toContain('fixture-private-account');
    expect((await save(saved.revision, null)).status).toBe(200);
    expect((await read('/api/budgets')).lanes[0].magpieQuota).toBeUndefined();
    expect(loadConfig(file).lanes[0]).toMatchObject({ windows });
  } finally {
    server.stop(true);
    gateway.stop(true);
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
