import { expect, test } from 'bun:test';
import type { LaneConfig } from './domain';
import { createMagpieQuotaReader, magpieQuotaWaitReason } from './magpie-quota';

test('reads the selected Magpie account once per gateway and checks percentage windows', async () => {
  const now = Date.now();
  const card = {
    provider: 'opencode-go', user: 'fixture-account', readAt: new Date(now - 1000).toISOString(),
    windows: [
      { name: '5 hours', remaining: 100 },
      { name: '7 days', remaining: 0.5, resetsAt: new Date(now + 60_000).toISOString() },
      { name: 'Month', remaining: 95 },
      { name: 'Images', remaining: 0, text: true, lane: 'image' },
      { name: 'Balance', remaining: 0, balance: 10, unit: 'credits' },
    ],
  };
  const paths: string[] = [];
  const server = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch(request) {
      paths.push(new URL(request.url).pathname);
      return Response.json({ data: [card, { ...card, user: 'another-account' }] });
    },
  });
  try {
    const lane: LaneConfig = {
      id: 'matched', agent: 'codex', provider: 'magpie', model: 'opencode-go/fixture', account: 'quota',
      slots: 1, priority: 1, windows: [], baseUrl: new URL('/proxy/v1/', server.url).href,
      magpieQuota: { provider: 'opencode-go', user: card.user, reservePercent: 0 },
    };
    const read = createMagpieQuotaReader();
    const lanes = [lane,
      { ...lane, id: 'ambiguous', magpieQuota: { provider: 'opencode-go', reservePercent: 0 } },
      { ...lane, id: 'missing', magpieQuota: { provider: 'unrelated', reservePercent: 0 } },
    ];
    const [quotas] = await Promise.all([read(lanes), read(lanes)]);
    expect(paths).toEqual(['/proxy/v1/magpie/quotas']);
    const observed = quotas.get(lane.id);
    expect(observed).toMatchObject({
      status: 'observed', observedAt: now - 1000,
      windows: [
        { name: '5 hours', remainingPercent: 100, resetAt: null },
        { name: '7 days', remainingPercent: 0.5, resetAt: now + 60_000 },
        { name: 'Month', remainingPercent: 95, resetAt: null },
      ],
    });
    expect(magpieQuotaWaitReason(observed, now, 0)).toBeNull();
    expect(magpieQuotaWaitReason(observed, now, 0.5)).toBe('quota');
    expect(magpieQuotaWaitReason(observed, now + 60_000, 0)).toBe('stale');
    expect(quotas.get('ambiguous')).toEqual({ status: 'magpie_account_ambiguous' });
    expect(quotas.get('missing')).toEqual({ status: 'magpie_account_missing' });
  } finally {
    server.stop(true);
  }
});
