import { safeGetLocalStorage, safeSetLocalStorage } from './storage';
type List = 'notes' | 'jobs' | 'companies';
const key = (name: List) => 'pm_public_v1_' + name;
// Render a short-lived placeholder while React Query refreshes the public list.
export function readList<T>(name: List): T[] | undefined {
  const item = safeGetLocalStorage<{ at: number; rows: T[] } | null>(
    key(name),
    null,
  );
  if (!item || !Array.isArray(item.rows) || !Number.isFinite(item.at)) return;
  const age = Date.now() - item.at;
  if (age >= 0 && age < (name === 'notes' ? 900000 : 120000)) return item.rows;
}
export function saveList<T>(name: List, rows: T[]) {
  safeSetLocalStorage(key(name), { at: Date.now(), rows });
  return rows;
}
