// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { saveList, readList } from '../utils/publicList';
import { limitedNetwork } from '../utils/navigation';
it('expires public jobs sooner than lesson snapshots', () => {
  vi.useFakeTimers();
  try {
    saveList('notes', [{ day: 4 }]);
    saveList('jobs', [{ title: 'Test' }]);
    expect(readList('jobs')).toHaveLength(1);
    vi.advanceTimersByTime(120001);
    expect(readList('jobs')).toBeUndefined();
    expect(readList('notes')).toHaveLength(1);
    vi.advanceTimersByTime(900000);
    expect(readList('notes')).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});
it('avoids prefetch on data saver or slow links', () => {
  for (const connection of [
    { saveData: true },
    { effectiveType: '3g' },
    { effectiveType: '4g' },
  ]) {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: connection,
    });
    expect(limitedNetwork()).toBe(connection.effectiveType !== '4g');
  }
  Reflect.deleteProperty(navigator, 'connection');
});
