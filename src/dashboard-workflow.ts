import type { Attempt, TaskStatus } from './domain';

export const dashboardTaskStages = [
  { id: 'queue', title: '任务入队', description: '协调者创建任务，仓库事件也可自动入队' },
  { id: 'schedule', title: '额度调度', description: '复核执行通道、额度、预算与并发' },
  { id: 'execute', title: '受监督执行', description: '在独立工作树中运行代理' },
  { id: 'result', title: '检查点与结果', description: '记录结果，可写任务可保留检查点' },
] as const;

type DashboardTaskPhase = typeof dashboardTaskStages[number]['id'];

const phases: Record<TaskStatus, DashboardTaskPhase> = {
  queued: 'queue',
  waiting_quota: 'schedule',
  waiting_dependency: 'schedule',
  waiting_human: 'schedule',
  running: 'execute',
  cancelling: 'execute',
  blocked: 'result',
  completed: 'result',
  failed: 'result',
  cancelled: 'result',
};

export function dashboardTaskPhase(status: TaskStatus, attempts: readonly Pick<Attempt, 'stage'>[]): DashboardTaskPhase {
  const active = attempts.find((attempt) => attempt.stage !== 'done');
  if (active?.stage === 'checkpoint') return 'result';
  if (status === 'blocked' && active) return 'execute';
  return phases[status];
}
