import type { LaneConfig, QuotaFlowConfig, TaskRole } from './domain';

export function laneSupportsReadOnly(lane: LaneConfig): boolean {
  return !lane.command?.length;
}

export function lanesForRole(config: QuotaFlowConfig, role: TaskRole): LaneConfig[] {
  const assigned = config.routing.roleLanes?.[role];
  return assigned ? config.lanes.filter((lane) => lane.id === assigned) : config.lanes;
}
