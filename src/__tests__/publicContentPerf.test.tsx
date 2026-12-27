// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

vi.mock('../services/apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  isBackendApiConfigured: () => true,
}));
vi.mock('../services/supabaseClient', () => ({ getSupabaseClient: () => null }));

import { apiRequest } from '../services/apiClient';
import { useLiveOpportunities } from '../hooks/useLiveContent';

describe('Public opportunity query deduplication', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('shares one request and retains full data while filtering open jobs per observer', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const opportunities = [
      { id: 'open', slug: 'open', status: 'active', expiryDate: '2999-01-01' },
      { id: 'closed', slug: 'closed', status: 'closed' },
    ];
    vi.mocked(apiRequest).mockResolvedValue({ opportunities });
    const { result, unmount } = renderHook(() => ({
      open: useLiveOpportunities(false),
      all: useLiveOpportunities(true),
    }), {
      wrapper: ({ children }: { children: ReactNode }) =>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(result.current.all.data).toEqual(opportunities));
    expect(result.current.open.data).toEqual([opportunities[0]]);
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith('/api/opportunities', { cache: 'no-cache' });
    expect(client.getQueryData(['cms', 'opportunities'])).toEqual(opportunities);
    unmount();
    client.clear();
  });
});
