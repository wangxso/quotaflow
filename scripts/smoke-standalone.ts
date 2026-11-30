import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import type { DashboardWorkerRun } from '../src/dashboard-worker-logs';
import type { Attempt, Task } from '../src/domain';
import type { SupervisorStop } from '../src/supervisor';
import { archiveName, executableName, hostTarget, packageFiles, releaseRoot, run, sha256 } from './standalone-artifact';

async function waitFor<T>(description: string, read: () => T | undefined | Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const value = await read();
    if (value !== undefined) return value;
    await Bun.sleep(100);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function startTaskFromDashboard(executable: string, root: string, configPath: string, taskId: string) {
  const dashboard = Bun.spawn([executable, 'dashboard', '--port', '0', '--config', configPath], {
    cwd: root,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    windowsHide: true,
  });
  const stderr = new Response(dashboard.stderr).text();
  let startup = '';
  const stdout = dashboard.stdout.pipeThrough(new TextDecoderStream()).pipeTo(new WritableStream<string>({
    write(chunk) { startup += chunk; },
  }));
  const requestId = 'standalone-smoke';
  const taskPath = `/api/tasks/${taskId}`;
  try {
    const url = await waitFor('Dashboard startup', () => {
      if (dashboard.exitCode !== null) throw new Error(`Dashboard exited with code ${dashboard.exitCode}`);
      if (startup.trimEnd().endsWith('}')) return new URL(JSON.parse(startup).listening);
    });
    async function request(path: string, init?: RequestInit) {
      const response = await fetch(new URL(path, url), { signal: AbortSignal.timeout(5_000), ...init });
      if (!response.ok) throw new Error(`${path} returned ${response.status}: ${await response.text()}`);
      return response;
    }

    assert.equal((await (await request('/api/health')).json()).status, 'ok');
    assert.match(await (await request('/')).text(), /QuotaFlow/);
    assert.ok((await (await request('/assets/app.js')).text()).length > 0);
    const sessionResponse = await request('/api/session');
    const session = await sessionResponse.json();
    const cookie = sessionResponse.headers.get('set-cookie')?.split(';', 1)[0];
    assert.ok(cookie && session.csrfToken);
    const started = await request(`${taskPath}/actions`, {
      method: 'POST',
      headers: {
        origin: url.origin,
        cookie,
        'content-type': 'application/json',
        'x-quotaflow-csrf': session.csrfToken,
      },
      body: JSON.stringify({ action: 'start', confirmTaskId: taskId, requestId }),
    });
    assert.equal(started.status, 202);
    assert.ok((await started.json()).workerPid > 0);

    const { task, attempts, worker } = await waitFor('Dashboard Worker exit', async () => {
      const detail: { task: Task; attempts: Attempt[]; workerRuns: DashboardWorkerRun[] } =
        await (await request(taskPath)).json();
      const worker = detail.workerRuns.find((run) => run.requestId === requestId);
      if (worker?.state === 'failed') throw new Error(worker.error ?? 'Worker failed to spawn');
      if (worker?.state === 'exited') return { ...detail, worker };
    });
    const log = await (await request(`${taskPath}/workers/${requestId}/log`)).json();
    assert.equal(worker.exitCode, 0, worker.error ?? 'Dashboard Worker exited with an error');
    assert.equal(task.status, 'completed', JSON.parse(log.text).error);
    assert.equal(attempts.length, 1);
    assert.ok(task.checkpoint);
    return { task, attempt: attempts[0]! };
  } catch (error) {
    dashboard.kill();
    throw new Error(`Standalone Dashboard smoke failed\n${(await stderr).trim()}`, { cause: error });
  } finally {
    dashboard.kill();
    await Promise.all([dashboard.exited, stdout, stderr]);
  }
}

const args = process.argv.slice(2);
if (args.length > 1) throw new Error('Usage: bun run smoke:standalone [archive.tar.gz]');
const archive = resolve(args[0] ?? join(releaseRoot, archiveName(hostTarget)));
const archiveHash = await sha256(archive);
assert.equal(readFileSync(`${archive}.sha256`, 'utf8').trim(), `${archiveHash}  ${basename(archive)}`);

const root = mkdtempSync(join(tmpdir(), 'quotaflow standalone '));
try {
  run(['tar', '-xzf', archive, '-C', root], root);
  const folder = join(root, basename(archive, '.tar.gz'));
  const executable = join(folder, executableName(hostTarget));
  assert.deepEqual(readdirSync(folder).sort(), packageFiles(hostTarget).sort());
  assert.equal(JSON.parse(readFileSync(join(folder, 'BUILD.json'), 'utf8')).target, hostTarget);
  assert.match(run([executable, '--help'], root), /quotaflow dashboard/);
  run([executable, 'config', 'validate', '--config', join(folder, 'quotaflow.config.example.json')], root);

  const repo = join(root, 'fixture repository');
  mkdirSync(repo);
  run(['git', 'init'], repo);
  run(['git', '-c', 'user.name=QuotaFlow', '-c', 'user.email=standalone@localhost', 'commit', '--allow-empty', '-m', 'Fixture'], repo);
  const command = process.platform === 'win32'
    ? [
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      '-NoProfile', '-NonInteractive', '-Command',
      "Set-Content -LiteralPath 'standalone-result.txt' -Value 'standalone fixture' -Encoding ASCII",
    ]
    : ['/bin/sh', '-c', "printf 'standalone fixture\\n' > standalone-result.txt"];
  const now = Date.now();
  const config = {
    version: 1,
    database: './state/state.sqlite',
    worktreeRoot: './worktrees',
    defaultRepo: './fixture repository',
    routing: { allowedProviders: ['local'] },
    lanes: [{
      id: 'standalone', agent: 'codex', model: 'fixture', provider: 'local', account: 'local',
      priority: 1, slots: 1, command,
      windows: [{ key: 'smoke', remaining: 1, reserve: 0, observedAt: now, resetAt: now + 300_000 }],
    }],
  };
  const configPath = join(root, 'smoke.config.json');
  writeFileSync(configPath, JSON.stringify(config));
  const cli = (args: string[], file = configPath) => run([executable, ...args, '--config', file], root);
  const queued: Task = JSON.parse(cli(['task', 'add', 'Standalone smoke fixture']));
  const { task, attempt } = await startTaskFromDashboard(executable, root, configPath, queued.id);
  assert.equal(run(['git', 'show', `${task.checkpoint}:standalone-result.txt`], task.workspacePath).trim(), 'standalone fixture');
  const receipt = join(root, 'worktrees', '.attempts', task.id, String(attempt.id), 'stopped.json');
  const stop: SupervisorStop = JSON.parse(readFileSync(receipt, 'utf8'));
  assert.equal(stop.exitCode, 0);
  assert.equal(stop.activeProcesses, 0);

  const backup = join(root, 'snapshot.sqlite');
  const created = JSON.parse(cli(['backup', 'create', '--output', backup]));
  const inspected = JSON.parse(cli(['backup', 'inspect', backup]));
  assert.equal(inspected.integrity, 'ok');
  assert.equal(inspected.sha256, created.sha256);
  assert.equal(inspected.counts.tasks, 1);
  const restoreConfig = join(root, 'restore.config.json');
  writeFileSync(restoreConfig, JSON.stringify({ ...config, database: './restored.sqlite' }));
  cli(['backup', 'restore', backup, '--force'], restoreConfig);
  assert.ok(cli(['task', 'list', '--status', 'completed'], restoreConfig).includes(task.id));

  console.log(JSON.stringify({
    target: hostTarget,
    archive: basename(archive),
    sha256: archiveHash,
    dashboardWorker: task.status,
    supervisorStop: { exitCode: stop.exitCode, activeProcesses: stop.activeProcesses },
    backupRestore: { integrity: inspected.integrity, schemaVersion: inspected.schemaVersion },
  }, null, 2));
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
}
