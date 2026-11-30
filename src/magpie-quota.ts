import type { LaneConfig, MagpieQuotaConfig } from './domain';

type Row = Record<string, unknown>;
type ReadFailure = 'magpie_unavailable' | 'magpie_account_missing' | 'magpie_account_ambiguous' | 'magpie_no_windows';

interface MagpieQuotaWindow {
  name: string;
  remainingPercent: number;
  resetAt: number | null;
  unlimited: boolean;
}

type MagpieQuotaObservation =
  | { status: 'observed'; observedAt: number; windows: MagpieQuotaWindow[] }
  | { status: ReadFailure };

export type MagpieQuotaObservations = ReadonlyMap<string, MagpieQuotaObservation>;
export type ReadMagpieQuotas = (lanes: readonly LaneConfig[]) => Promise<MagpieQuotaObservations>;

const maxObservationAgeMs = 5 * 60_000;

export function magpieQuotaUrl(baseUrl: string | undefined): URL | null {
  if (!baseUrl) return null;
  try {
    const url = new URL(baseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    const path = url.pathname.replace(/\/+$/, '');
    url.pathname = (path || '/v1') + '/magpie/quotas';
    return url;
  } catch {
    return null;
  }
}

function isRow(value: unknown): value is Row {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function timestamp(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

async function quotaCards(url: string): Promise<Row[] | null> {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    return isRow(payload) && Array.isArray(payload.data) ? payload.data.filter(isRow) : null;
  } catch {
    return null;
  }
}

function observe(cards: Row[] | null, config: MagpieQuotaConfig): MagpieQuotaObservation {
  if (!cards) return { status: 'magpie_unavailable' };
  const matches = cards.filter((card) => card.provider === config.provider && (!config.user || card.user === config.user));
  if (!matches.length) return { status: 'magpie_account_missing' };
  if (matches.length > 1) return { status: 'magpie_account_ambiguous' };

  const card = matches[0]!;
  const observedAt = timestamp(card.readAt ?? card.asOf);
  if (card.error || card.readError || observedAt === null || !Array.isArray(card.windows)) {
    return { status: 'magpie_unavailable' };
  }

  const windows: MagpieQuotaWindow[] = [];
  for (const window of card.windows) {
    if (!isRow(window)) return { status: 'magpie_unavailable' };
    // Schedule against the account's percentage windows.
    if (window.text === true || window.lane || window.balance != null) continue;
    const { name, remaining } = window;
    const resetAt = timestamp(window.resetsAt);
    if (typeof name !== 'string' || !name.trim()
      || typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0 || remaining > 100
      || (window.resetsAt != null && resetAt === null)) {
      return { status: 'magpie_unavailable' };
    }
    windows.push({ name, remainingPercent: remaining, resetAt, unlimited: window.unlimited === true });
  }
  if (!windows.length) return { status: 'magpie_no_windows' };
  return { status: 'observed', observedAt, windows };
}

export function magpieQuotaWaitReason(
  observation: MagpieQuotaObservation | undefined,
  now: number,
  reservePercent: number,
): ReadFailure | 'stale' | 'quota' | null {
  if (!observation) return 'magpie_unavailable';
  if (observation.status !== 'observed') return observation.status;
  if (observation.observedAt > now || now - observation.observedAt >= maxObservationAgeMs) return 'stale';
  const limited = observation.windows.filter((window) => !window.unlimited);
  if (limited.some((window) => window.resetAt !== null && window.resetAt <= now)) return 'stale';
  return limited.some((window) => window.remainingPercent <= reservePercent) ? 'quota' : null;
}

export function createMagpieQuotaReader(cacheMs = 30_000): ReadMagpieQuotas {
  const requests = new Map<string, { result: Promise<Row[] | null>; nextReadAt: number }>();
  const readCards = (url: string) => {
    const cached = requests.get(url);
    if (cached) return cached.result;
    const result = quotaCards(url);
    const request = { result, nextReadAt: Infinity };
    requests.set(url, request);
    void result.then((cards) => {
      request.nextReadAt = Date.now() + (cards ? cacheMs : Math.min(cacheMs, 5000));
    });
    return result;
  };
  return async (lanes) => {
    const now = Date.now();
    for (const [url, request] of requests) {
      if (request.nextReadAt <= now) requests.delete(url);
    }
    const observations = await Promise.all(lanes.map(async (lane) => {
      if (!lane.magpieQuota) return null;
      const url = magpieQuotaUrl(lane.baseUrl);
      const cards = url ? await readCards(url.href) : null;
      return [lane.id, observe(cards, lane.magpieQuota)] as const;
    }));
    return new Map(observations.filter((observation) => observation !== null));
  };
}

export const readMagpieQuotas = createMagpieQuotaReader();
