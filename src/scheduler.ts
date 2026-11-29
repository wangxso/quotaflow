import type { BudgetPolicy, LaneConfig, Reservation, Task } from './domain';
import type { MagpieQuotaObservations } from './magpie-quota';
import type { TaskStore } from './store';

export function reserveNext(
  store: TaskStore,
  lanes: LaneConfig[] | ((task: Task) => LaneConfig[]),
  now = Date.now(),
  budgets: BudgetPolicy[] = [],
  magpieQuotas?: MagpieQuotaObservations,
): Reservation | null {
  for (const task of store.listRunnable(now)) {
    const candidates = typeof lanes === 'function' ? lanes(task) : lanes;
    const reservation = store.reserve(task.id, candidates, now, budgets, magpieQuotas);
    if (reservation) return reservation;
  }
  return null;
}
