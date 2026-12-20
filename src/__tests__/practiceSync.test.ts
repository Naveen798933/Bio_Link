// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { syncPractice } from '../services/practiceSync';
import { record, dateKey } from '../utils/practice';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../services/supabaseClient', () => ({
  getSupabaseClient: () => ({ rpc }),
}));
vi.mock('../stores/useAuthStore', () => ({
  useAuthStore: { getState: () => ({ user: { id: 'alice' } }) },
}));
it('rejects an account switch before sending data', async () => {
  await expect(syncPractice('bob')).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});
it('sends device totals only and coalesces simultaneous requests', async () => {
  const day = dateKey(new Date());
  record('alice');
  rpc.mockResolvedValue({ data: [{ day_key: day, runs: 6, answers: {} }] });
  const [merged] = await Promise.all([
    syncPractice('alice'),
    syncPractice('alice'),
  ]);
  expect(merged[day].runs).toBe(6);
  expect(rpc).toHaveBeenCalledTimes(1);
  await syncPractice('alice');
  expect(rpc.mock.calls[1][1].p_days[day].runs).toBe(1);
  expect(rpc.mock.calls[1][1].p_device).toBe(rpc.mock.calls[0][1].p_device);
});
