import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { TASK_STATUSES, type QuotaFlowConfig, type Task } from './domain';
import { dashboardHistoryClearedEvent, MAX_ATTEMPTS_PER_TASK, type TaskStore } from './store';
import { dashboardCss, dashboardHtml, dashboardJs } from './dashboard-assets';
import { dashboardTaskPhase } from './dashboard-workflow';
import { lanesForRole, laneSupportsReadOnly } from './task-routing';
import { planGitHubActions, type GitHubGateRecord } from './github';
import { taskIdForGitHubAction } from './github-materialize';
import { checkpointChanges } from './worktree';
import { recoverInterruptedAttempts } from './recovery';
import { DashboardPublishError, type DashboardPublisher } from './dashboard-publish';
import { createDashboardPrTasks, DashboardPrTaskError, type ReadGitHubPull } from './dashboard-pr-tasks';
import { DashboardSettingsError, type DashboardSettings } from './dashboard-settings';
import { fetchGitHubPullDetails } from './github-api';
import { createMagpieQuotaReader, magpieQuotaWaitReason, type ReadMagpieQuotas } from './magpie-quota';
import {
  confirmWorkflow, listWorkflows, runnableWorkflowTasks, sendWorkflowMessage,
  workflowDetail, workflowStartRequest, WorkflowChatError,
} from './workflow-chat';
import {
  dashboardRequestIdPattern,
  dashboardWorkerRuns,
  readDashboardWorkerLog,
} from './dashboard-worker-logs';
import {
  DashboardGitHubWriteError,
  type DashboardGitHubActionInput,
  type DashboardGitHubActionResult,
} from './github-dashboard-actions';

interface DashboardRuntimeOptions {
  workerStarter?: DashboardWorkerStarter;
  workerLogDirectory?: string;
  githubActionHandler?: DashboardGitHubActionHandler;
  publisher?: DashboardPublisher;
  readPullRequest?: ReadGitHubPull;
}

export interface DashboardServerOptions extends DashboardRuntimeOptions {
  host?: string;
  port?: number;
  sessionTtlMs?: number;
  settings?: DashboardSettings;
  workflowSignal?: AbortSignal;
  readMagpieQuotas?: ReadMagpieQuotas;
  configure?: (config: QuotaFlowConfig) => DashboardRuntimeOptions;
}

export interface DashboardWorkerStart {
  pid: number;
  exited?: Promise<number>;
}

export type DashboardWorkerStarter = (input: {
  taskId: string;
  requestId: string;
}) => Promise<DashboardWorkerStart> | DashboardWorkerStart;

export type DashboardGitHubActionHandler = (
  input: DashboardGitHubActionInput,
) => Promise<DashboardGitHubActionResult>;

const securityHeaders = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store',
};

function json(value: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(value, {
    status,
    headers: {
      ...securityHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

interface DashboardSession {
  csrfToken: string;
  expiresAt: number;
}

class DashboardSessions {
  readonly #ttlMs: number;
  readonly #now: () => number;
  readonly #sessions = new Map<string, DashboardSession>();

  constructor(ttlMs: number, now: () => number) {
    if (!Number.isInteger(ttlMs) || ttlMs < 60_000 || ttlMs > 86_400_000) {
      throw new Error('Dashboard session TTL must be between 1 minute and 24 hours');
    }
    this.#ttlMs = ttlMs;
    this.#now = now;
  }

  get ttlMs(): number {
    return this.#ttlMs;
  }

  create(): { id: string; session: DashboardSession } {
    this.cleanup();
    const id = randomBytes(32).toString('hex');
    const session = {
      csrfToken: randomBytes(32).toString('hex'),
      expiresAt: this.#now() + this.#ttlMs,
    };
    this.#sessions.set(id, session);
    return { id, session };
  }

  get(id: string | null): DashboardSession | null {
    this.cleanup();
    if (!id) return null;
    const session = this.#sessions.get(id);
    if (!session || session.expiresAt <= this.#now()) {
      this.#sessions.delete(id);
      return null;
    }
    return session;
  }

  cleanup(): void {
    const now = this.#now();
    for (const [id, session] of this.#sessions) {
      if (session.expiresAt <= now) this.#sessions.delete(id);
    }
  }
}

const sessionCookie = 'quotaflow_dashboard_session';

function cookies(request: Request): Map<string, string> {
  const result = new Map<string, string>();
  const value = request.headers.get('cookie');
  if (!value) return result;
  for (const part of value.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    result.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
  }
  return result;
}

function sameSecret(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

function asset(value: string, contentType: string): Response {
  return new Response(value, {
    headers: {
      ...securityHeaders,
      'Content-Type': contentType,
    },
  });
}

function integer(value: string | null, field: string, fallback: number, minimum: number, maximum: number): number {
  if (value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${field} must be an integer between ${minimum} and ${maximum}`);
  }
  return parsed;
}

function repositoryForPath(config: QuotaFlowConfig, value: string): string {
  const repoPath = value.replace(/\/+$/, '');
  return (config.githubProjects ?? []).find((project) =>
    project.repoPath.replace(/\/+$/, '') === repoPath)?.repository ?? value;
}

function repositoryForTask(config: QuotaFlowConfig, task: Task): string {
  return repositoryForPath(config, task.repoPath);
}

function taskRepositories(config: QuotaFlowConfig): Map<string, string> {
  const repositories = new Map((config.githubProjects ?? []).map(({ repository, repoPath }) => [repository, repoPath]));
  if (config.defaultRepo) repositories.set(repositoryForPath(config, config.defaultRepo), config.defaultRepo);
  return repositories;
}

function taskSummary(store: TaskStore, task: Task, config: QuotaFlowConfig) {
  const attempts = store.attempts(task.id);
  return {
    id: task.id,
    title: task.title,
    repository: repositoryForTask(config, task),
    repoPath: task.repoPath,
    workspacePath: task.workspacePath,
    status: task.status,
    workflowPhase: dashboardTaskPhase(task.status, attempts),
    priority: task.priority,
    critical: task.critical,
    accessMode: task.accessMode,
    role: store.roleForTask(task),
    laneIds: [...new Set(attempts.map((attempt) => attempt.laneId))],
    checkpoint: task.checkpoint,
    nextWakeAt: task.nextWakeAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function eventSummary(store: TaskStore, tasks: Task[], config: QuotaFlowConfig) {
  return tasks
    .slice()
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, 30)
    .flatMap((task) => store.events(task.id).slice(-4).map((event) => ({
      id: event.id,
      taskId: task.id,
      taskTitle: task.title,
      repository: repositoryForTask(config, task),
      kind: event.kind,
      detail: event.detail,
      createdAt: event.createdAt,
    })))
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, 40);
}

function taskCounts(tasks: Task[]) {
  const byStatus = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<string, number>;
  for (const task of tasks) byStatus[task.status] = (byStatus[task.status] ?? 0) + 1;
  return byStatus;
}

function sanitizedConfig(config: QuotaFlowConfig) {
  return {
    database: config.database,
    worktreeRoot: config.worktreeRoot,
    defaultRepo: config.defaultRepo ?? null,
    defaultTaskRepository: config.defaultRepo ? repositoryForPath(config, config.defaultRepo) : null,
    taskRepositories: [...taskRepositories(config).keys()],
    githubWebhook: config.githubWebhook
      ? {
        host: config.githubWebhook.host,
        port: config.githubWebhook.port,
        path: config.githubWebhook.path,
        fetchGate: config.githubWebhook.fetchGate ?? true,
        requiredChecks: config.githubWebhook.requiredChecks ?? null,
      }
      : null,
    githubApp: config.githubApp ? { appId: config.githubApp.appId } : null,
    repositories: (config.githubProjects ?? []).map((project) => ({
      repository: project.repository,
      branchPrefixes: project.branchPrefixes,
      allowForks: project.allowForks ?? false,
      maxCiRerunsPerHead: project.maxCiRerunsPerHead ?? 1,
    })),
    laneCount: config.lanes.length,
    budgetPolicyCount: (config.budgets ?? []).length,
  };
}

function overview(store: TaskStore, config: QuotaFlowConfig, repository?: string) {
  const safeConfig = sanitizedConfig(config);
  const tasks = store.listTasks(undefined, { includeCleared: false })
    .filter((task) => !repository || repositoryForTask(config, task) === repository);
  const gates = store.listRecentGitHubGates(200)
    .filter((gate) => !repository || gate.repository === repository);
  const reruns = store.listRecentGitHubCiReruns(200)
    .filter((rerun) => !repository || rerun.repository === repository);
  const events = eventSummary(store, tasks, config);
  return {
    generatedAt: Date.now(),
    tasks: {
      total: tasks.length,
      byStatus: taskCounts(tasks),
      activeAttempts: store.activeAttempts().length,
    },
    github: {
      gates: gates.length,
      blockedGates: gates.filter((gate) => gate.evaluation.status === 'blocked').length,
      readyGates: gates.filter((gate) => gate.evaluation.status === 'ready_for_human_merge').length,
      reruns: reruns.length,
      requestedReruns: reruns.filter((rerun) => rerun.state === 'requested').length,
    },
    budgets: store.budgetStatus(config.budgets ?? []),
    recentTasks: tasks
      .slice()
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, 12)
      .map((task) => taskSummary(store, task, config)),
    recentEvents: events,
    latestEventId: store.latestEventId(),
    repositories: safeConfig.repositories,
    lanes: config.lanes.map((lane) => ({
      id: lane.id,
      agent: lane.agent,
      model: lane.model,
      provider: lane.provider,
      account: lane.account,
      slots: lane.slots,
      priority: lane.priority,
    })),
  };
}

function dashboardGateActions(store: TaskStore, gate: GitHubGateRecord) {
  if (gate.evaluation.reasons.some((reason) => reason.code === 'pull_not_open')) return [];
  return planGitHubActions(gate.evaluation).actions.map((action) => ({
    kind: action.kind,
    reasonCodes: action.reasonCodes,
    taskId: action.requiresHuman ? null : store.findTask(taskIdForGitHubAction(action.actionKey))?.id ?? null,
  }));
}

function githubData(store: TaskStore, url: URL, repository?: string) {
  const limit = integer(url.searchParams.get('limit'), 'limit', 100, 1, 500);
  return {
    generatedAt: Date.now(),
    gates: store.listRecentGitHubGates(limit)
      .filter((gate) => !repository || gate.repository === repository)
      .map((gate) => ({
        repository: gate.repository,
        pullNumber: gate.pullNumber,
        headSha: gate.headSha,
        policyHash: gate.policyHash,
        status: gate.evaluation.status,
        evaluation: gate.evaluation,
        nextActions: dashboardGateActions(store, gate),
        createdAt: gate.createdAt,
        updatedAt: gate.updatedAt,
      })),
    reruns: store.listRecentGitHubCiReruns(limit)
      .filter((rerun) => !repository || rerun.repository === repository),
  };
}

function repositoryFilter(url: URL): string | undefined {
  const value = url.searchParams.get('repository')?.trim();
  if (!value) return undefined;
  if (value.length > 1024 || /[\x00-\x1f\x7f]/.test(value)) {
    throw new Error('repository filter is invalid');
  }
  return value;
}

function eventStream(
  store: TaskStore,
  config: QuotaFlowConfig,
  request: Request,
  url: URL,
): Response {
  const repository = repositoryFilter(url);
  const cursorValue = url.searchParams.get('cursor') ?? request.headers.get('last-event-id');
  let cursor = cursorValue === null
    ? store.latestEventId()
    : Number(cursorValue);
  if (!Number.isSafeInteger(cursor) || cursor < 0) {
    return json({ error: 'invalid_cursor' }, 400);
  }
  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown, id?: number) => {
        if (closed) return;
        const lines = [
          'retry: 3000',
          ...(id === undefined ? [] : [`id: ${id}`]),
          `event: ${event}`,
          `data: ${JSON.stringify(data)}`,
          '',
          '',
        ];
        controller.enqueue(encoder.encode(lines.join('\n')));
      };
      const stop = (close = false) => {
        if (closed) return;
        closed = true;
        if (timer) clearInterval(timer);
        if (heartbeat) clearInterval(heartbeat);
        if (close) {
          try {
            controller.close();
          } catch {
            // The client may close the stream between the abort signal and cleanup.
          }
        }
      };
      const flush = () => {
        if (closed) return;
        try {
          const scanned = store.eventsAfter(cursor, 250);
          if (scanned.length === 0) return;
          cursor = scanned.at(-1)!.id;
          const rows = scanned
            .filter((event) => !event.taskHistoryCleared || event.kind === dashboardHistoryClearedEvent)
            .filter((event) => !repository || repositoryForPath(config, event.taskRepoPath) === repository);
          if (rows.length === 0) return;
          const totalIds = rows.map((event) => event.id);
          const tasks = new Map<string, ReturnType<typeof taskSummary>>();
          send('events', rows.map((event) => ({
            id: event.id,
            taskId: event.taskId,
            taskTitle: event.taskTitle,
            taskStatus: event.taskStatus,
            repository: repositoryForPath(config, event.taskRepoPath),
            repoPath: event.taskRepoPath,
            task: event.taskHistoryCleared ? null : (() => {
              let task = tasks.get(event.taskId);
              if (!task) {
                task = taskSummary(store, store.getTask(event.taskId), config);
                tasks.set(event.taskId, task);
              }
              return task;
            })(),
            kind: event.kind,
            detail: event.detail,
            createdAt: event.createdAt,
          })), Math.max(...totalIds));
        } catch {
          send('stream_error', { message: 'Event stream unavailable' });
          stop(true);
        }
      };

      send('ready', { cursor, repository: repository ?? null });
      if (cursorValue !== null) flush();
      timer = setInterval(flush, 1000);
      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: heartbeat ${Date.now()}\n\n`));
        } catch {
          stop();
        }
      }, 15_000);
      request.signal.addEventListener('abort', () => stop(true), { once: true });
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
      if (heartbeat) clearInterval(heartbeat);
    },
  });
  return new Response(stream, {
    headers: {
      ...securityHeaders,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

function sessionResponse(
  request: Request,
  sessions: DashboardSessions,
  actions: string[],
  githubActions: string[],
  githubRepositories: string[],
): Response {
  const currentId = cookies(request).get(sessionCookie) ?? null;
  let id = currentId;
  let session = sessions.get(id);
  let setCookie: Record<string, string> = {};
  if (!session) {
    const created = sessions.create();
    id = created.id;
    session = created.session;
    setCookie = {
      'Set-Cookie': [
        `${sessionCookie}=${id}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Strict',
        `Max-Age=${Math.floor(sessions.ttlMs / 1000)}`,
      ].join('; '),
    };
  }
  return json({
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    actor: 'local-dashboard',
    actions,
    historyClear: true,
    githubActions,
    githubRepositories,
  }, 200, setCookie);
}

async function dashboardWriteBody(
  request: Request,
  url: URL,
  sessions: DashboardSessions,
  maxLength = 4096,
): Promise<Record<string, unknown> | Response> {
  if (request.headers.get('origin') !== url.origin) return json({ error: 'origin_rejected' }, 403);
  const session = sessions.get(cookies(request).get(sessionCookie) ?? null);
  if (!session) return json({ error: 'session_required' }, 401);
  const csrf = request.headers.get('x-quotaflow-csrf');
  if (!csrf || !sameSecret(session.csrfToken, csrf)) return json({ error: 'csrf_rejected' }, 403);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return json({ error: 'content_type_required' }, 415);
  }
  const bodyText = await request.text();
  if (bodyText.length > maxLength) return json({ error: 'payload_too_large' }, 413);
  try {
    const parsed = JSON.parse(bodyText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
}

async function dashboardSettingsRoute(
  store: TaskStore,
  settings: DashboardSettings | undefined,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!settings) return json({ error: 'settings_unavailable' }, 503);
  try {
    if (request.method === 'GET') return json(settings.view());
    const body = await dashboardWriteBody(request, url, sessions, 131_072);
    if (body instanceof Response) return body;
    return json(store.db.transaction(() => settings.save(body)).immediate());
  } catch (error) {
    if (error instanceof DashboardSettingsError) return json({ error: error.code, detail: error.detail }, error.status);
    return json({ error: request.method === 'GET' ? 'settings_read_failed' : 'settings_write_failed' }, 503);
  }
}

async function dashboardTaskHistory(
  store: TaskStore,
  config: QuotaFlowConfig,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const preview = request.method === 'GET';
  const input: Record<string, unknown> | Response = preview ? {
    scope: url.searchParams.get('scope') ?? 'cancelled',
    repository: url.searchParams.get('repository'),
  } : await dashboardWriteBody(request, url, sessions);
  if (input instanceof Response) return input;
  const { scope, repository } = input;
  if ((scope !== 'cancelled' && scope !== 'completed' && scope !== 'all')
    || (repository !== null && (typeof repository !== 'string' || !repository.trim() || repository.length > 1024
      || /[\x00-\x1f\x7f]/.test(repository)))) {
    return json({ error: 'invalid_history_scope' }, 400);
  }
  const query = { scope, repository } as const;
  const matchesRepository = (path: string) => repository === null || repositoryForPath(config, path) === repository;
  if (preview) return json(store.previewDashboardHistory(query, matchesRepository));

  if (typeof input.requestId !== 'string' || !dashboardRequestIdPattern.test(input.requestId)) {
    return json({ error: 'invalid_request_id' }, 400);
  }
  if (typeof input.previewToken !== 'string' || !/^[0-9a-f]{64}$/.test(input.previewToken)) {
    return json({ error: 'confirmation_rejected' }, 403);
  }
  const result = store.clearDashboardHistory(query, matchesRepository, {
    actor: 'local-dashboard', requestId: input.requestId, previewToken: input.previewToken,
  });
  return json(result, 'error' in result ? 409 : 200);
}

async function dashboardCreateTask(
  store: TaskStore,
  config: QuotaFlowConfig,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
): Promise<Response> {
  const body = await dashboardWriteBody(request, url, sessions);
  if (body instanceof Response) return body;
  const { requestId, repository, accessMode } = body;
  if (typeof requestId !== 'string' || !dashboardRequestIdPattern.test(requestId)) {
    return json({ error: 'invalid_request_id' }, 400);
  }
  const repoPath = typeof repository === 'string' ? taskRepositories(config).get(repository) : undefined;
  if (!repoPath) return json({ error: 'task_repository_not_configured' }, 403);
  if (accessMode !== 'write' && accessMode !== 'read_only') {
    return json({ error: 'invalid_access_mode' }, 400);
  }
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!title || title.length > 160 || /[\r\n\x00]/.test(title)) return json({ error: 'invalid_task_title' }, 400);
  if (!prompt || prompt.length > 2800 || prompt.includes('\x00')) return json({ error: 'invalid_task_prompt' }, 400);

  const digest = createHash('sha256').update(JSON.stringify([requestId, repository, repoPath, title, prompt, accessMode])).digest('hex');
  const id = `qf-ui-${digest.slice(0, 32)}`;
  const result = store.createTaskOnce({
    id,
    title,
    prompt,
    repoPath,
    workspacePath: join(config.worktreeRoot, id),
    accessMode,
    eventDetail: { source: 'dashboard', actor: 'local-dashboard', repository, requestId },
  });
  return json({ task: taskSummary(store, result.task, config), replayed: !result.created }, result.created ? 201 : 200);
}

async function dashboardPrTaskRoute(
  store: TaskStore,
  config: QuotaFlowConfig,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
  prTasks: ReturnType<typeof createDashboardPrTasks>,
): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const body = await dashboardWriteBody(request, url, sessions, 8192);
  if (body instanceof Response) return body;
  try {
    if (url.pathname.endsWith('/preview')) return json(await prTasks.preview(body.url));
    const result = await prTasks.create(body);
    return json({ task: taskSummary(store, result.task, config), replayed: !result.created }, result.created ? 201 : 200);
  } catch (error) {
    if (error instanceof DashboardPrTaskError) return json({ error: error.code }, error.status);
    return json({ error: 'github_pr_task_failed' }, 500);
  }
}

async function launchDashboardWorker(
  store: TaskStore,
  taskId: string,
  requestId: string,
  starter: DashboardWorkerStarter,
): Promise<number> {
  try {
    const worker = await starter({ taskId, requestId });
    store.recordDashboardWorkerEvent({ taskId, requestId, outcome: 'started', pid: worker.pid });
    if (worker.exited) {
      void worker.exited
        .then((exitCode) => store.recordDashboardWorkerEvent({ taskId, requestId, outcome: 'exited', pid: worker.pid, exitCode }))
        .catch((error) => store.recordDashboardWorkerEvent({
          taskId, requestId, outcome: 'exited', pid: worker.pid,
          error: error instanceof Error ? error.message : 'Worker exit status unavailable',
        }));
    }
    return worker.pid;
  } catch (error) {
    store.recordDashboardWorkerEvent({
      taskId, requestId, outcome: 'spawn_failed',
      error: error instanceof Error ? error.message : 'Worker spawn failed',
    });
    throw error;
  }
}

async function dashboardTaskAction(
  store: TaskStore,
  config: QuotaFlowConfig,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
  workerStarter: DashboardWorkerStarter | undefined,
): Promise<Response> {
  const body = await dashboardWriteBody(request, url, sessions);
  if (body instanceof Response) return body;
  const match = /^\/api\/tasks\/([^/]+)\/actions$/.exec(url.pathname);
  if (!match) return json({ error: 'not_found' }, 404);
  let taskId: string;
  try {
    taskId = decodeURIComponent(match[1]!);
  } catch {
    return json({ error: 'invalid_task_id' }, 400);
  }
  const action = body.action;
  if (action !== 'cancel' && action !== 'retry' && action !== 'start') {
    return json({ error: 'invalid_action' }, 400);
  }
  if (body.confirmTaskId !== taskId) return json({ error: 'confirmation_rejected' }, 403);
  if (typeof body.requestId !== 'string' || !dashboardRequestIdPattern.test(body.requestId)) {
    return json({ error: 'invalid_request_id' }, 400);
  }
  if (!store.findTask(taskId)) return json({ error: 'task_not_found' }, 404);
  if (action === 'start' && !workerStarter) return json({ error: 'worker_unavailable' }, 503);
  try {
    const result = store.performDashboardTaskAction({
      taskId,
      action,
      actor: 'local-dashboard',
      requestId: body.requestId,
    });
    let workerPid: number | null = null;
    if (action === 'start' && !result.replayed) {
      try {
        workerPid = await launchDashboardWorker(store, taskId, body.requestId, workerStarter!);
      } catch {
        return json({ error: 'worker_start_failed' }, 502);
      }
    }
    return json({
      status: result.replayed ? 'replayed' : 'accepted',
      action,
      task: taskSummary(store, result.task, config),
      requestId: body.requestId,
      ...(action === 'start' ? { workerPid } : {}),
    }, result.replayed ? 200 : 202);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Dashboard action failed';
    if (
      message.includes('cannot be retried')
      || message.includes('cannot be cancelled')
      || message.includes('active attempt')
      || message.includes('attempt limit')
      || message.includes('cannot be started')
      || message.includes('is not due')
      || message.includes('reused with different content')
    ) {
      return json({ error: 'action_conflict', message }, 409);
    }
    return json({ error: 'action_failed' }, 500);
  }
}

async function dashboardWorkflows(
  store: TaskStore,
  config: QuotaFlowConfig,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
  canLaunch: boolean,
  start: () => void,
  readQuotas: ReadMagpieQuotas,
): Promise<Response> {
  const lanes = lanesForRole(config, 'coordinator').filter(laneSupportsReadOnly);
  const enabled = canLaunch && lanes.length > 0;
  try {
    if (request.method === 'GET') {
      if (url.pathname === '/api/workflows') {
        const quotas = await readQuotas(lanes);
        const now = Date.now();
        const hasQuotaObservation = lanes.some((lane) => {
          if (lane.magpieQuota) {
            const reason = magpieQuotaWaitReason(quotas.get(lane.id), now, 0);
            return reason === null || reason === 'quota';
          }
          return lane.windows.length > 0 && lane.windows.every((window) =>
            window.remaining !== null && window.observedAt <= now && window.resetAt > now);
        });
        return json({ items: listWorkflows(store), enabled, hasQuotaObservation });
      }
      return json(workflowDetail(store, url.pathname.slice('/api/workflows/'.length)));
    }
    if (request.method !== 'POST' || url.pathname !== '/api/workflows') return json({ error: 'method_not_allowed' }, 405);
    const body = await dashboardWriteBody(request, url, sessions, 12_000);
    if (body instanceof Response) return body;
    if (!enabled) return json({ error: 'workflow_unavailable' }, 503);
    const repositories = taskRepositories(config);
    if (body.action === 'confirm') {
      if (typeof body.id !== 'string' || typeof body.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token)) {
        return json({ error: 'confirmation_rejected' }, 403);
      }
      const result = confirmWorkflow(store, body.id, body.token, repositories);
      start();
      return json(result, 202);
    }
    if (body.action !== 'message') return json({ error: 'invalid_action' }, 400);
    if (typeof body.requestId !== 'string' || !dashboardRequestIdPattern.test(body.requestId)) {
      return json({ error: 'invalid_request_id' }, 400);
    }
    const id = body.id ?? null;
    const turnId = body.expectedTurnId ?? null;
    if ((id !== null && (typeof id !== 'string' || typeof turnId !== 'string')) || (id === null && turnId !== null)) {
      return json({ error: 'workflow_changed' }, 409);
    }
    if (typeof body.message !== 'string') return json({ error: 'workflow_invalid_message' }, 400);
    const repository = typeof body.repository === 'string' ? body.repository : '';
    const repoPath = repositories.get(repository);
    if (!repoPath) return json({ error: 'task_repository_not_configured' }, 403);
    const result = sendWorkflowMessage(store, {
      workflowId: id, expectedTurnId: typeof turnId === 'string' ? turnId : null,
      repository, repoPath, requestId: body.requestId, workspaceRoot: config.worktreeRoot, message: body.message,
    });
    start();
    return json(result, 202);
  } catch (error) {
    if (error instanceof WorkflowChatError) return json({ error: error.code }, error.status);
    return json({ error: 'workflow_failed' }, 500);
  }
}

async function dashboardPublication(
  store: TaskStore,
  publisher: DashboardPublisher | undefined,
  request: Request,
  url: URL,
  sessions: DashboardSessions,
  encodedId: string,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const body = request.method === 'POST' ? await dashboardWriteBody(request, url, sessions) : null;
  if (body instanceof Response) return body;
  if (!publisher) return json({ error: 'publisher_unavailable' }, 503);
  let taskId: string;
  try {
    taskId = decodeURIComponent(encodedId);
  } catch {
    return json({ error: 'invalid_task_id' }, 400);
  }
  const task = store.findTask(taskId);
  if (!task) return json({ error: 'task_not_found' }, 404);
  try {
    if (!body) return json(await publisher.preview(task));
    if (typeof body.requestId !== 'string' || !dashboardRequestIdPattern.test(body.requestId)) {
      return json({ error: 'invalid_request_id' }, 400);
    }
    return json(await publisher.publish(task, body.confirmation, body.requestId));
  } catch (error) {
    if (error instanceof DashboardPublishError) return json({ error: error.code }, error.status);
    return json({ error: 'publisher_unavailable' }, 503);
  }
}

async function dashboardGitHubAction(
  request: Request,
  url: URL,
  sessions: DashboardSessions,
  handler: DashboardGitHubActionHandler | undefined,
): Promise<Response> {
  const body = await dashboardWriteBody(request, url, sessions);
  if (body instanceof Response) return body;
  if (!handler) return json({ error: 'github_action_unavailable' }, 503);
  const action = body.action;
  if (action !== 'approve' && action !== 'merge' && action !== 'ready') {
    return json({ error: 'invalid_action' }, 400);
  }
  if (
    typeof body.repository !== 'string'
    || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(body.repository)
  ) {
    return json({ error: 'invalid_repository' }, 400);
  }
  const repository = body.repository.toLowerCase();
  if (
    typeof body.pullNumber !== 'number'
    || !Number.isInteger(body.pullNumber)
    || body.pullNumber <= 0
  ) {
    return json({ error: 'invalid_pull_number' }, 400);
  }
  if (typeof body.expectedHeadSha !== 'string' || !/^[0-9a-f]{40}$/i.test(body.expectedHeadSha)) {
    return json({ error: 'invalid_head_sha' }, 400);
  }
  const expectedHeadSha = body.expectedHeadSha.toLowerCase();
  if (typeof body.requestId !== 'string' || !dashboardRequestIdPattern.test(body.requestId)) {
    return json({ error: 'invalid_request_id' }, 400);
  }
  const confirmTarget = `${repository}#${body.pullNumber}@${expectedHeadSha}`;
  if (body.confirmTarget !== confirmTarget) {
    return json({ error: 'confirmation_rejected', expected: confirmTarget }, 403);
  }
  try {
    const result = await handler({
      action,
      repository,
      pullNumber: body.pullNumber,
      expectedHeadSha,
      requestId: body.requestId,
      actor: 'local-dashboard',
    });
    return json(result, result.status === 'accepted' ? 202 : 200);
  } catch (error) {
    if (error instanceof DashboardGitHubWriteError) {
      const status = error.status >= 400 && error.status <= 599 ? error.status : 409;
      return json({
        error: error.code,
        message: error.message,
        ...(error.httpStatus === null ? {} : { githubStatus: error.httpStatus }),
      }, status);
    }
    return json({ error: 'github_action_failed' }, 500);
  }
}

function dashboardHandler(
  store: TaskStore,
  config: QuotaFlowConfig,
  sessions: DashboardSessions,
  options: DashboardServerOptions,
  startWorkflows: () => void,
  readQuotas: ReadMagpieQuotas,
) {
  const { workerStarter, workerLogDirectory, githubActionHandler, publisher } = options;
  const prTasks = createDashboardPrTasks(store, config, options.readPullRequest ?? fetchGitHubPullDetails);
  const writeActions = ['cancel', 'retry', ...(workerStarter ? ['start'] : [])];
  const githubActions = githubActionHandler ? ['approve', 'merge', 'ready'] : [];
  const githubRepositories = githubActionHandler
    ? (config.githubProjects ?? []).map((project) => project.repository.toLowerCase()).sort()
    : [];
  const route = async function route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/workflows' || url.pathname.startsWith('/api/workflows/')) {
      return dashboardWorkflows(store, config, request, url, sessions,
        Boolean(workerStarter && options.workflowSignal && !options.workflowSignal.aborted), startWorkflows, readQuotas);
    }
    if (url.pathname === '/api/settings') return dashboardSettingsRoute(store, options.settings, request, url, sessions);
    if (url.pathname === '/api/github/pr-tasks' || url.pathname === '/api/github/pr-tasks/preview') {
      return dashboardPrTaskRoute(store, config, request, url, sessions, prTasks);
    }
    const publication = /^\/api\/tasks\/([^/]+)\/publication$/.exec(url.pathname);
    if (publication) return dashboardPublication(store, publisher, request, url, sessions, publication[1]!);
    if (url.pathname === '/api/task-history') return dashboardTaskHistory(store, config, request, url, sessions);
    if (request.method === 'POST' && url.pathname === '/api/tasks') {
      return dashboardCreateTask(store, config, request, url, sessions);
    }
    if (request.method === 'POST' && url.pathname === '/api/github/actions') {
      return dashboardGitHubAction(request, url, sessions, githubActionHandler);
    }
    if (request.method === 'POST' && url.pathname.startsWith('/api/tasks/')) {
      return dashboardTaskAction(store, config, request, url, sessions, workerStarter);
    }
    if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
    if (url.pathname === '/') return asset(dashboardHtml, 'text/html; charset=utf-8');
    if (url.pathname === '/assets/app.css') return asset(dashboardCss, 'text/css; charset=utf-8');
    if (url.pathname === '/assets/app.js') return asset(dashboardJs, 'text/javascript; charset=utf-8');
    if (url.pathname === '/api/health') {
      return json({
        status: 'ok',
        generatedAt: Date.now(),
        readOnly: false,
        writeActions,
        githubActions,
        githubRepositories,
      });
    }
    if (url.pathname === '/api/session') {
      return sessionResponse(request, sessions, writeActions, githubActions, githubRepositories);
    }
    if (url.pathname === '/api/overview') {
      return json(overview(store, config, repositoryFilter(url)));
    }
    if (url.pathname === '/api/events/stream') {
      return eventStream(store, config, request, url);
    }
    if (url.pathname === '/api/config') return json(sanitizedConfig(config));
    if (url.pathname === '/api/tasks') {
      const status = url.searchParams.get('status');
      if (status && !TASK_STATUSES.includes(status as typeof TASK_STATUSES[number])) {
        return json({ error: 'invalid_status' }, 400);
      }
      const repository = repositoryFilter(url);
      const items = store.listTasks(status as typeof TASK_STATUSES[number] | undefined, { includeCleared: false })
        .filter((task) => !repository || repositoryForTask(config, task) === repository)
        .slice()
        .sort((left, right) => right.updatedAt - left.updatedAt)
        .map((task) => taskSummary(store, task, config));
      return json({ generatedAt: Date.now(), items });
    }
    const workerLogMatch = /^\/api\/tasks\/([^/]+)\/workers\/([^/]+)\/log$/.exec(url.pathname);
    if (workerLogMatch) {
      let taskId: string;
      let requestId: string;
      try {
        taskId = decodeURIComponent(workerLogMatch[1]!);
        requestId = decodeURIComponent(workerLogMatch[2]!);
      } catch {
        return json({ error: 'invalid_worker_log_path' }, 400);
      }
      if (!dashboardRequestIdPattern.test(requestId)) {
        return json({ error: 'invalid_request_id' }, 400);
      }
      const task = store.findTask(taskId);
      if (!task || !workerLogDirectory) return json({ error: 'worker_log_not_found' }, 404);
      const run = dashboardWorkerRuns(store.events(task.id), workerLogDirectory)
        .find((candidate) => candidate.requestId === requestId);
      if (!run || !run.logAvailable) return json({ error: 'worker_log_not_found' }, 404);
      const log = readDashboardWorkerLog(workerLogDirectory, requestId);
      if (!log) return json({ error: 'worker_log_not_found' }, 404);
      return json({
        generatedAt: Date.now(),
        taskId: task.id,
        requestId,
        ...log,
      });
    }
    const taskMatch = /^\/api\/tasks\/([^/]+)(\/checkpoint)?$/.exec(url.pathname);
    if (taskMatch) {
      let taskId: string;
      try {
        taskId = decodeURIComponent(taskMatch[1]!);
      } catch {
        return json({ error: 'invalid_task_id' }, 400);
      }
      const task = store.findTask(taskId);
      if (!task) return json({ error: 'task_not_found' }, 404);
      if (taskMatch[2]) {
        const checkpoint = task.checkpoint;
        if (!checkpoint || task.accessMode !== 'write') return json({ error: 'checkpoint_unavailable' }, 404);
        try {
          return json({ checkpoint, ...checkpointChanges(task.repoPath, checkpoint) });
        } catch {
          return json({ error: 'checkpoint_unavailable' }, 409);
        }
      }
      const events = store.events(task.id);
      const attempts = store.attempts(task.id);
      const role = store.roleForTask(task);
      const assigned = config.lanes.find((lane) => lane.id === config.routing.roleLanes?.[role]);
      return json({
        generatedAt: Date.now(),
        task: { ...task, role },
        assignedLane: assigned ? { id: assigned.id, agent: assigned.agent, model: assigned.model, hasCommand: Boolean(assigned.command?.length) } : null,
        canPublish: Boolean(
          publisher && task.status === 'completed' && task.accessMode === 'write' && task.checkpoint
          && config.githubProjects?.some((project) => project.repoPath === task.repoPath),
        ),
        attempts,
        workflowPhase: dashboardTaskPhase(task.status, attempts),
        attemptLimit: MAX_ATTEMPTS_PER_TASK,
        events,
        workerRuns: dashboardWorkerRuns(events, workerLogDirectory),
        usage: store.usageForTask(task.id),
        budgetLeases: store.budgetLeasesForTask(task.id),
        handoffNote: task.handoff ? store.handoffForCheckpoint(task.id, task.checkpoint) : null,
      });
    }
    if (url.pathname === '/api/github') return json(githubData(store, url, repositoryFilter(url)));
    if (url.pathname === '/api/budgets') {
      const quotas = await readQuotas(config.lanes);
      const now = Date.now();
      return json({
        generatedAt: now,
        policies: store.budgetStatus(config.budgets ?? [], now),
        lanes: config.lanes.map((lane) => {
          const observation = quotas.get(lane.id);
          return {
            id: lane.id,
            agent: lane.agent,
            model: lane.model,
            provider: lane.provider,
            account: lane.account,
            slots: lane.slots,
            priority: lane.priority,
            windows: lane.windows,
            ...(lane.magpieQuota ? { magpieQuota: {
              reason: magpieQuotaWaitReason(observation, now, lane.magpieQuota.reservePercent),
              observedAt: observation?.status === 'observed' ? observation.observedAt : null,
              windows: observation?.status === 'observed' ? observation.windows : [],
            } } : {}),
          };
        }),
      });
    }
    return json({ error: 'not_found' }, 404);
  };
  return async function handle(request: Request): Promise<Response> {
    try {
      return await route(request);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const invalidQuery = message.includes('must be an integer between');
      return json({ error: invalidQuery ? 'invalid_query' : 'internal_error' }, invalidQuery ? 400 : 500);
    }
  };
}

function loopback(host: string): boolean {
  return host === '127.0.0.1' || host === '::1' || host === 'localhost';
}

export function startDashboardServer(
  store: TaskStore,
  config: QuotaFlowConfig,
  options: DashboardServerOptions = {},
) {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 8788;
  if (!loopback(host)) throw new Error('Dashboard host must be a loopback address');
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('Dashboard port must be an integer between 0 and 65535');
  }
  const sessions = new DashboardSessions(options.sessionTtlMs ?? 28_800_000, Date.now);
  const readQuotas = options.readMagpieQuotas ?? createMagpieQuotaReader();
  let current = options.settings?.current() ?? config;
  let runtime = { ...options, ...options.configure?.(current) };
  let busy = false;
  function syncRuntime() {
    const next = options.settings?.current() ?? current;
    if (next !== current) {
      current = next;
      runtime = { ...options, ...options.configure?.(current) };
      handle = dashboardHandler(store, current, sessions, runtime, wakeWorkflows, readQuotas);
    }
  }
  async function dispatchWorkflows() {
    if (busy || !options.workflowSignal || options.workflowSignal.aborted) return;
    busy = true;
    try {
      syncRuntime();
      const starter = runtime.workerStarter;
      if (!starter) return;
      const dispatchConfig = current;
      for (const attempt of store.activeAttempts()) {
        if (/^qf-(chat|turn|step)-/.test(attempt.taskId) && store.getTask(attempt.taskId).status !== 'blocked') {
          recoverInterruptedAttempts(store, current, { taskId: attempt.taskId });
        }
      }
      const tasks = runnableWorkflowTasks(store, Date.now());
      if (!tasks.length) return;
      const ready = tasks.map((task) => {
        const candidates = lanesForRole(dispatchConfig, store.roleForTask(task));
        return { task, lanes: task.accessMode === 'read_only' ? candidates.filter(laneSupportsReadOnly) : candidates };
      });
      const quotas = await readQuotas([...new Set(ready.flatMap(({ lanes }) => lanes))]);
      syncRuntime();
      let launches = 0;
      for (const { task, lanes } of ready) {
        if (options.workflowSignal.aborted || launches === 6 || current !== dispatchConfig) break;
        if (!store.prepareWorkflowTask(task.id, lanes, Date.now(), dispatchConfig.budgets ?? [], quotas)) continue;
        const requestId = workflowStartRequest(task);
        try {
          const action = store.performDashboardTaskAction({ taskId: task.id, action: 'start', actor: 'workflow-coordinator', requestId });
          if (!action.replayed) {
            launches += 1;
            await launchDashboardWorker(store, task.id, requestId, starter);
          }
        } catch {
          // A simultaneous operator action can take the task, and launch failures are recorded on the task.
        }
      }
    } catch {
      // Try again on the next tick if the database is temporarily unavailable.
    } finally {
      busy = false;
    }
  }
  function wakeWorkflows() { void dispatchWorkflows(); }
  let handle = dashboardHandler(store, current, sessions, runtime, wakeWorkflows, readQuotas);
  const server = Bun.serve({
    hostname: host,
    port,
    maxRequestBodySize: 131_072,
    fetch(request, server) {
      syncRuntime();
      const path = new URL(request.url).pathname;
      if (path.endsWith('/publication') || path.startsWith('/api/github/pr-tasks')) server.timeout(request, 120);
      return handle(request);
    },
  });
  if (options.workflowSignal && !options.workflowSignal.aborted) {
    const timer = setInterval(wakeWorkflows, 1500);
    timer.unref();
    options.workflowSignal.addEventListener('abort', () => clearInterval(timer), { once: true });
    wakeWorkflows();
  }
  return server;
}
