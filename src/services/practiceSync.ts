import { activity, dateKey, type Activity } from '../utils/practice';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';
import { getSupabaseClient } from './supabaseClient';
import { useAuthStore } from '../stores/useAuthStore';

const pending = new Map<string, Promise<Activity>>();
export async function syncPractice(user: string): Promise<Activity> {
  const client = getSupabaseClient();
  if (!client || useAuthStore.getState().user?.id !== user)
    throw Error('Sign in required');
  const key = 'pm_practice_device_' + user;
  let device = safeGetLocalStorage(key, '');
  if (!device) {
    device = crypto.randomUUID();
    safeSetLocalStorage(key, device);
    if (safeGetLocalStorage(key, '') !== device)
      throw Error('Storage unavailable');
  }
  // Never feed account totals back into the device counters.
  const payload = {
    p_owner: user,
    p_device: device,
    p_days: activity(user),
    p_today: dateKey(new Date()),
  };
  const batch = JSON.stringify(payload);
  const existing = pending.get(batch);
  if (existing) return existing;
  const task = (async () => {
    const { data, error } = await client.rpc('sync_practice', payload);
    if (error || !Array.isArray(data)) throw Error('Practice sync unavailable');
    return Object.fromEntries(
      data.map((row) => [
        row.day_key,
        { runs: Number(row.runs), answers: row.answers },
      ]),
    );
  })();
  pending.set(batch, task);
  try {
    return await task;
  } finally {
    pending.delete(batch);
  }
}
