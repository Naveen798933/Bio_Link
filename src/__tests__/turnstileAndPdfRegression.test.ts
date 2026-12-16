import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTurnstileStore } from '../stores/useTurnstileStore';

describe('Adaptive Turnstile Store, apiClient Replay & jsPDF v4 Compatibility', () => {
  afterEach(() => {
    useTurnstileStore.setState({
      isOpen: false,
      waiters: [],
      recentToken: null,
    });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('opens adaptive Turnstile challenge and resolves multiple concurrent waiters with one token', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '0x4AAAAAABBBCCCDDD');

    const store = useTurnstileStore.getState();
    const p1 = store.openChallenge('Burst detected');
    const p2 = store.openChallenge('Concurrent request');

    expect(useTurnstileStore.getState().isOpen).toBe(true);
    expect(useTurnstileStore.getState().waiters).toHaveLength(2);

    useTurnstileStore.getState().resolveChallenge('turnstile-verified-xyz');

    await expect(p1).resolves.toBe('turnstile-verified-xyz');
    await expect(p2).resolves.toBe('turnstile-verified-xyz');
    expect(useTurnstileStore.getState().isOpen).toBe(false);

    // Recent token is reused smoothly without re-opening modal within TTL
    const immediate = await useTurnstileStore.getState().openChallenge();
    expect(immediate).toBe('turnstile-verified-xyz');
    expect(useTurnstileStore.getState().isOpen).toBe(false);
  });

  it('apiRequest handles 403 turnstileRequired, solves challenge, and replays once with x-turnstile-token', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:4000');
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '0x4AAAAAABBBCCCDDD');

    const { useTurnstileStore: freshStore } = await import(
      '../stores/useTurnstileStore'
    );
    const { apiRequest } = await import('../services/apiClient');

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: 'Verification needed',
            turnstileRequired: true,
          }),
          {
            status: 403,
            headers: {
              'Content-Type': 'application/json',
              'X-Turnstile-Required': 'true',
            },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, attemptId: 'att-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const reqPromise = apiRequest<{ ok: boolean; attemptId: string }>(
      '/api/quizzes/start',
      { method: 'POST', body: JSON.stringify({ category: 'topic' }) }
    );

    // Wait briefly for modal state to open, then solve challenge cleanly
    await vi.waitFor(() => {
      expect(freshStore.getState().isOpen).toBe(true);
    });
    freshStore.getState().resolveChallenge('cf-replay-token-999');

    const res = await reqPromise;
    expect(res).toEqual({ ok: true, attemptId: 'att-1' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const replayHeaders = (fetchMock.mock.calls[1][1]?.headers ?? {}) as Record<
      string,
      string
    >;
    expect(replayHeaders['x-turnstile-token']).toBe('cf-replay-token-999');
  });

  it('generates valid multi-page A4 PDF cleanly using upgraded jsPDF v4 API', async () => {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'px',
      format: 'a4',
    });

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    expect(pageW).toBeGreaterThan(0);
    expect(pageH).toBeGreaterThan(0);

    pdf.setFontSize(14);
    pdf.text('Python Mama Day 01 Page 1', 24, 36);
    pdf.addPage();
    pdf.text('Python Mama Day 01 Page 2', 24, 36);

    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    const signature = new TextDecoder().decode(bytes.slice(0, 5));
    expect(signature).toBe('%PDF-');
  });
});
