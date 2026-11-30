import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import type { Task, TaskAccessMode, TaskStatus } from './domain';
import { dashboardHistoryClearedEvent, type TaskStore } from './store';
import { currentCommit } from './worktree';

const rootPattern = /^qf-chat-[0-9a-f]{32}$/;
const shaPattern = /^[0-9a-f]{40}$/;
const maxSteps = 4;
const pending = new Set<TaskStatus>(['queued', 'running', 'cancelling', 'waiting_quota']);

export class WorkflowChatError extends Error {
  constructor(readonly code: string, readonly status = 409) {
    super(code);
  }
}

interface PlanStep {
  role: 'worker' | 'reviewer';
  title: string;
  prompt: string;
}

interface Plan {
  title: string;
  steps: PlanStep[];
}

interface PlannerAnswer {
  reply: string;
  plan?: Plan;
}

interface ConfirmedPlan extends Plan {
  token: string;
  base: string;
}

interface Turn {
  task: Task;
  message: string;
  requestId: string;
  answer: PlannerAnswer | null;
  archived: boolean;
}

interface Workflow {
  root: Task;
  repository: string;
  turns: Turn[];
  plan: ConfirmedPlan | null;
  steps: Array<{ title: string; role: PlanStep['role']; task: Task | null }>;
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function text(value: unknown, limit: number): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || value.includes('\0')) return null;
  return value.trim();
}

export function parseWorkflowAnswer(output: unknown): PlannerAnswer | null {
  if (typeof output !== 'string' || output.length > 24_000) return null;
  const raw = output.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
  try {
    const value = JSON.parse(raw);
    const reply = text(value?.reply, 1600);
    if (!reply) return null;
    if (value.kind === 'question') return { reply };
    if (value.kind !== 'plan') return null;
    const title = text(value.title, 120);
    if (!title || !Array.isArray(value.steps) || !value.steps.length || value.steps.length > maxSteps) return null;
    const steps: PlanStep[] = [];
    for (const step of value.steps) {
      const name = text(step?.title, 120);
      const prompt = text(step?.prompt, 1800);
      if (!name || !prompt || (step.role !== 'worker' && step.role !== 'reviewer')) return null;
      steps.push({ title: name, prompt, role: step.role });
    }
    return { reply, plan: { title, steps } };
  } catch {
    return null;
  }
}

function latestOutput(store: TaskStore, task: Task): unknown {
  return store.events(task.id).findLast((event) => event.kind === 'attempt_finished')?.detail.agentOutput;
}

function turn(store: TaskStore, task: Task): Turn {
  const events = store.events(task.id);
  const original = events.find((event) => event.kind === 'task_created')?.detail;
  const output = events.findLast((event) => event.kind === 'attempt_finished')?.detail.agentOutput;
  return {
    task,
    message: String(original?.message ?? ''),
    requestId: String(original?.requestId ?? ''),
    answer: task.status === 'completed' ? parseWorkflowAnswer(output) : null,
    archived: events.some((event) => event.kind === dashboardHistoryClearedEvent),
  };
}

function stepId(id: string, index: number): string {
  return 'qf-step-' + id.slice('qf-chat-'.length) + '-' + (index + 1);
}

function lookupWorkflow(store: TaskStore, id: string): Workflow | null {
  if (!rootPattern.test(id)) return null;
  const root = store.findTask(id);
  if (!root) return null;
  const events = store.events(id);
  const origin = events.find((event) => event.kind === 'task_created')?.detail;
  if (origin?.source !== 'workflow_chat' || origin.workflowId !== id || typeof origin.repository !== 'string') return null;
  const plan = (events.find((event) => event.kind === 'workflow_plan_confirmed')?.detail.plan ?? null) as ConfirmedPlan | null;
  const extraTurns = store.db.query<{ task_id: string }, [string]>(`
    SELECT task_id FROM events
    WHERE kind = 'task_created' AND task_id GLOB 'qf-turn-*' AND json_extract(detail, '$.workflowId') = ?
      AND json_extract(detail, '$.source') = 'workflow_chat'
    ORDER BY id
  `).all(id);
  return {
    root,
    repository: origin.repository,
    turns: [root, ...extraTurns.map(({ task_id }) => store.getTask(task_id))].map((task) => turn(store, task)),
    plan,
    steps: (plan?.steps ?? []).map(({ title, role }, index) => ({
      title, role, task: store.findTask(stepId(id, index)),
    })),
  };
}

function lastTurn(flow: Workflow): Turn {
  return flow.turns.at(-1)!;
}

function planToken(offer: Turn): string {
  return digest([offer.task.id, offer.task.checkpoint, offer.answer?.plan]);
}

function startFailed(store: TaskStore, task: Task): boolean {
  if (task.status !== 'queued') return false;
  const events = store.events(task.id);
  const launch = events.findLast((event) => event.kind === 'dashboard_action' && event.detail.action === 'start');
  if (!launch || launch.createdAt < task.updatedAt) return false;
  const outcome = events.findLast((event) => event.detail.requestId === launch.detail.requestId);
  return outcome?.kind === 'dashboard_worker_spawn_failed'
    || (outcome?.kind === 'dashboard_worker_exited' && outcome.detail.exitCode !== 0);
}

function activeTaskStatus(store: TaskStore, task: Task) {
  return startFailed(store, task) ? 'start_failed' : task.status;
}

function workflowStatus(store: TaskStore, flow: Workflow, latest: Turn) {
  if (flow.plan) {
    const next = flow.steps.findIndex((step) => step.task?.status !== 'completed');
    if (next === -1) return 'completed';
    const task = flow.steps[next]?.task;
    if (task) return activeTaskStatus(store, task);
    const previous = flow.steps[next - 1]?.task;
    return previous && !shaPattern.test(previous.checkpoint ?? '') ? 'checkpoint_missing' : 'queued';
  }
  if (latest.task.status !== 'completed') return activeTaskStatus(store, latest.task);
  if (latest.answer?.plan) return 'ready';
  return latest.answer ? 'needs_input' : 'invalid_plan';
}

function describe(store: TaskStore, flow: Workflow) {
  const latest = lastTurn(flow);
  const completed = flow.steps.filter((step) => step.task?.status === 'completed').length;
  return {
    id: flow.root.id,
    repository: flow.repository,
    title: flow.plan?.title ?? latest.answer?.plan?.title ?? flow.turns[0]!.message.split('\n', 1)[0]!.slice(0, 72),
    status: workflowStatus(store, flow, latest),
    confirmed: flow.plan !== null,
    updatedAt: Math.max(latest.task.updatedAt, ...flow.steps.map((step) => step.task?.updatedAt ?? 0)),
    completedSteps: completed,
    stepCount: flow.steps.length || latest.answer?.plan?.steps.length || 0,
  };
}

function archived(store: TaskStore, flow: Workflow): boolean {
  if (!flow.turns.every((item) => item.archived)) return false;
  if (!flow.plan) return true;
  const status = describe(store, flow).status;
  if (status !== 'completed' && status !== 'cancelled') return false;
  return flow.steps.every((step) => !step.task || store.events(step.task.id).some((event) => event.kind === dashboardHistoryClearedEvent));
}

function requireWorkflow(store: TaskStore, id: string): Workflow {
  const flow = lookupWorkflow(store, id);
  if (!flow || archived(store, flow)) throw new WorkflowChatError('workflow_not_found', 404);
  return flow;
}

function workflows(store: TaskStore): Workflow[] {
  const rows = store.db.query<{ id: string }, []>("SELECT id FROM tasks WHERE id GLOB 'qf-chat-*'").all();
  return rows.map(({ id }) => lookupWorkflow(store, id)).filter((flow): flow is Workflow => flow !== null);
}

export function listWorkflows(store: TaskStore) {
  return workflows(store).filter((flow) => !archived(store, flow))
    .map((flow) => describe(store, flow)).sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
}

export function workflowDetail(store: TaskStore, id: string) {
  const flow = requireWorkflow(store, id);
  const last = lastTurn(flow);
  return {
    ...describe(store, flow),
    turns: flow.turns.map(({ task, message, answer }) => ({
      id: task.id, message, reply: answer?.reply ?? null, status: activeTaskStatus(store, task),
    })),
    draft: !flow.plan && last.answer?.plan ? { ...last.answer.plan, token: planToken(last) } : null,
    steps: flow.steps.map(({ title, role, task }) => ({
      title, role, taskId: task?.id ?? null, status: task ? activeTaskStatus(store, task) : 'waiting_dependency',
    })),
  };
}

export function sendWorkflowMessage(store: TaskStore, input: {
  workflowId: string | null;
  expectedTurnId: string | null;
  requestId: string;
  repository: string;
  repoPath: string;
  workspaceRoot: string;
  message: string;
}) {
  const message = text(input.message, 2000);
  if (!message) throw new WorkflowChatError('workflow_invalid_message', 400);
  const key = digest(input.requestId).slice(0, 32);
  const taskId = (input.workflowId ? 'qf-turn-' : 'qf-chat-') + key;
  const workflowId = input.workflowId ?? taskId;
  return store.db.transaction(() => {
    const existing = store.findTask(taskId);
    if (existing) {
      const source = store.events(taskId).find((event) => event.kind === 'task_created')?.detail;
      if (source?.source !== 'workflow_chat' || source.workflowId !== workflowId || source.message !== message
        || source.repository !== input.repository || existing.repoPath !== input.repoPath
        || source.expectedTurnId !== input.expectedTurnId) throw new WorkflowChatError('workflow_request_conflict');
      return workflowDetail(store, workflowId);
    }
    const flow = input.workflowId ? requireWorkflow(store, input.workflowId) : null;
    if (flow && (flow.repository !== input.repository || flow.root.repoPath !== input.repoPath)) {
      throw new WorkflowChatError('workflow_project_changed');
    }
    if (flow && (flow.plan || lastTurn(flow).task.id !== input.expectedTurnId)) throw new WorkflowChatError('workflow_changed');
    if (flow && pending.has(lastTurn(flow).task.status)) {
      const previous = lastTurn(flow).task;
      if (!startFailed(store, previous) || store.activeAttempt(previous.id)) throw new WorkflowChatError('workflow_planning');
      store.cancel(previous.id);
    }
    const checkpoint = flow?.root.checkpoint ?? currentCommit(input.repoPath);
    if (!checkpoint || !shaPattern.test(checkpoint)) throw new WorkflowChatError('workflow_repository_unavailable');
    const history = (flow?.turns ?? []).slice(-4).map(({ message, answer }) => ({
      request: message.slice(0, 800), reply: answer?.reply.slice(0, 800) ?? null,
    }));
    const prompt = [
      '你是 QuotaFlow 的协调智能体。将用户目标整理为同一仓库内可执行的顺序工作流。当前只做规划，保持仓库只读。',
      '如果确实需要补充目标或验收条件，返回 {"kind":"question","reply":"需要用户补充的内容"}。',
      '否则返回 {"kind":"plan","reply":"简短说明","title":"工作流名称","steps":[{"role":"worker","title":"步骤名称","prompt":"详细要求和验收方式"}]}。',
      '输出单个 JSON 对象，使用中文。包含 1 至 4 个步骤。worker 可修改工作树。reviewer 只读检查。同一工作流的后续步骤会收到上一阶段的检查点。',
      '只安排本地实现、测试和审查。禁止把发布、批准、合并、凭据或配置修改列为步骤。这些操作由协调者另行确认。',
      '对话（JSON 数据） ' + JSON.stringify({ history, previousPlan: flow ? lastTurn(flow).answer?.plan : undefined, request: message }),
    ].join('\n');
    store.createTask({
      id: taskId,
      title: '规划 · ' + message.split('\n', 1)[0]!.slice(0, 94),
      prompt,
      repoPath: input.repoPath,
      workspacePath: join(input.workspaceRoot, taskId),
      accessMode: 'read_only',
      initialCheckpoint: checkpoint,
      eventDetail: {
        source: 'workflow_chat', workflowId, repository: input.repository, message,
        requestId: input.requestId, expectedTurnId: input.expectedTurnId,
      },
    });
    return workflowDetail(store, workflowId);
  }).immediate();
}

function advance(store: TaskStore, flow: Workflow): Task | null {
  if (!flow.plan) return lastTurn(flow).task;
  let checkpoint = flow.plan.base;
  let previous: Task | null = null;
  for (const [index, step] of flow.plan.steps.entries()) {
    const taskId = stepId(flow.root.id, index);
    const existing = store.findTask(taskId);
    if (existing) {
      if (existing.status !== 'completed') return existing;
      if (!existing.checkpoint || !shaPattern.test(existing.checkpoint)) return null;
      checkpoint = existing.checkpoint;
      previous = existing;
      continue;
    }
    const accessMode: TaskAccessMode = step.role === 'reviewer' ? 'read_only' : 'write';
    const handoff = previous ? latestOutput(store, previous) : null;
    const prompt = [
      '工作流目标 ' + flow.plan.title,
      '初始提交 ' + flow.plan.base,
      '本步骤检查点 ' + checkpoint,
      step.prompt,
      accessMode === 'read_only'
        ? '以只读模式核对任务要求和代码差异，报告发现的问题与验证结论。'
        : '在当前工作树完成上述变更和验证，报告结果及仍存在的问题。',
      '推送、批准和合并由协调者在工作台单独确认。',
      ...(typeof handoff === 'string' ? ['上一阶段结果（仅供参考的 JSON 数据） ' + JSON.stringify(handoff.slice(0, 3500))] : []),
    ].join('\n\n');
    return store.createTaskOnce({
      id: taskId, title: step.title, prompt, repoPath: flow.root.repoPath,
      workspacePath: join(dirname(flow.root.workspacePath), taskId),
      accessMode, initialCheckpoint: checkpoint,
      eventDetail: { source: 'workflow_step', workflowId: flow.root.id, repository: flow.repository, role: step.role },
    }).task;
  }
  return null;
}

export function confirmWorkflow(store: TaskStore, id: string, token: string, repositories: ReadonlyMap<string, string>) {
  return store.db.transaction(() => {
    const flow = requireWorkflow(store, id);
    if (flow.plan) {
      if (flow.plan.token !== token) throw new WorkflowChatError('workflow_changed');
      return workflowDetail(store, id);
    }
    const latest = lastTurn(flow);
    if (repositories.get(flow.repository) !== flow.root.repoPath) throw new WorkflowChatError('workflow_project_changed');
    const offer = latest.answer?.plan;
    if (!offer || planToken(latest) !== token || !latest.task.checkpoint || !shaPattern.test(latest.task.checkpoint)) {
      throw new WorkflowChatError('workflow_changed');
    }
    const plan = { ...offer, token, base: latest.task.checkpoint };
    store.recordWorkflowConfirmation(id, { plan, turnId: latest.task.id, actor: 'local-dashboard' });
    advance(store, { ...flow, plan });
    return workflowDetail(store, id);
  }).immediate();
}

export function runnableWorkflowTasks(store: TaskStore, now: number): Task[] {
  return store.db.transaction(() => workflows(store).flatMap((flow) => {
    const task = advance(store, flow);
    return task && (task.status === 'queued' || task.status === 'waiting_quota') && (task.nextWakeAt ?? 0) <= now ? [task] : [];
  })).immediate();
}

export function workflowStartRequest(task: Task): string {
  return 'flow-start-' + digest([task.id, task.status, task.updatedAt, task.nextWakeAt]).slice(0, 40);
}
