// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockRemoveChannel = vi.fn();
const mockSubscribe = vi.fn();
const tableHandlers = new Map<string, () => void>();

const mockChannelInstance = {
  on: vi.fn(
    (
      _type: string,
      filter: { event: string; schema: string; table: string },
      cb: () => void
    ) => {
      tableHandlers.set(filter.table, cb);
      return mockChannelInstance;
    }
  ),
  subscribe: mockSubscribe,
};

const mockChannel = vi.fn(() => mockChannelInstance);

vi.mock('../services/apiClient', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
  apiRequest: vi.fn(),
  isBackendApiConfigured: () => true,
}));

vi.mock('../services/supabaseClient', () => ({
  getSupabaseClient: () => ({
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
  }),
}));

import {
  CMS_REALTIME_TABLE_KEYS,
  createKeyedInvalidator,
  useLiveCmsRealtimeSync,
} from '../hooks/useLiveContent';

function SyncHarness() {
  useLiveCmsRealtimeSync();
  return null;
}

describe('CMS Realtime Cache Synchronization', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    tableHandlers.clear();
    mockChannel.mockClear();
    mockChannelInstance.on.mockClear();
    mockSubscribe.mockClear();
    mockRemoveChannel.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('subscribes to learning_topics instead of note_topics alongside all CMS tables', () => {
    const tables = CMS_REALTIME_TABLE_KEYS.map((entry) => entry.table);
    expect(tables).not.toContain('note_topics');
    expect(tables).toEqual(
      expect.arrayContaining([
        'notes',
        'note_assets',
        'learning_topics',
        'opportunities',
        'companies',
        'announcements',
        'site_settings',
      ])
    );
  });

  it('preserves simultaneous invalidations for distinct keys while debouncing duplicate bursts', () => {
    const invalidated: Array<readonly string[]> = [];
    const { schedule, clearAll } = createKeyedInvalidator(
      (key) => invalidated.push(key),
      250
    );

    // Burst for multiple keys + duplicate hits on notes
    schedule(['cms', 'companies']);
    schedule(['cms', 'opportunities']);
    schedule(['cms', 'notes']);
    schedule(['cms', 'notes']);
    schedule(['cms', 'announcements']);
    schedule(['cms', 'settings']);

    expect(invalidated).toHaveLength(0);

    vi.advanceTimersByTime(250);

    // All 5 distinct keys must flush cleanly without cancelling one another
    expect(invalidated).toEqual([
      ['cms', 'companies'],
      ['cms', 'opportunities'],
      ['cms', 'notes'],
      ['cms', 'announcements'],
      ['cms', 'settings'],
    ]);

    // Pending timers must cancel cleanly on clearAll()
    schedule(['cms', 'notes']);
    clearAll();
    vi.advanceTimersByTime(500);
    expect(invalidated).toHaveLength(5);
  });

  it('wires Supabase postgres_changes handlers and invalidates all affected React Query caches', () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <SyncHarness />
      </QueryClientProvider>
    );

    expect(mockChannel).toHaveBeenCalledWith('pm-live-cms-sync');
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    expect(tableHandlers.has('note_topics')).toBe(false);
    expect(tableHandlers.has('learning_topics')).toBe(true);

    // Simulate simultaneous DB updates on companies, opportunities, notes/learning_topics, announcements, and site_settings
    act(() => {
      tableHandlers.get('companies')?.();
      tableHandlers.get('learning_topics')?.();
      tableHandlers.get('announcements')?.();
      tableHandlers.get('site_settings')?.();
      vi.advanceTimersByTime(250);
    });

    const calledKeys = invalidateSpy.mock.calls.map((c) => c[0]?.queryKey);
    expect(calledKeys).toEqual(
      expect.arrayContaining([
        ['cms', 'companies'],
        ['cms', 'opportunities'],
        ['cms', 'notes'],
        ['cms', 'announcements'],
        ['cms', 'settings'],
      ])
    );

    // Separate opportunities table change also invalidates opportunities cache
    invalidateSpy.mockClear();
    act(() => {
      tableHandlers.get('opportunities')?.();
      vi.advanceTimersByTime(250);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['cms', 'opportunities'],
    });

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
  });
});
