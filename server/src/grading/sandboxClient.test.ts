import { afterEach, expect, it, vi } from 'vitest';
import { evaluateCodeAgainstTests } from './sandboxClient.js';

vi.mock('../config/env.js', () => ({
  isPythonSandboxConfigured: () => true,
  serverEnv: { pythonSandboxUrl: 'https://example.invalid/api/python', pythonSandboxToken: 'x'.repeat(32) },
}));

afterEach(() => { vi.unstubAllGlobals(); });
const hidden = { id: 'test', stdin: 'private', expectedOutput: 'private', isHidden: true, marksWeight: 1 };

it('does not award success without tests', async () => {
  expect((await evaluateCodeAgainstTests('', [])).status).toBe('Evaluation Unavailable');
});

it.each([
  [{}, 'Evaluation Unavailable'],
  [{ run: { stdout: 'private', code: 0 } }, 'Accepted'],
  [{ run: { stdout: 'no', code: 0 } }, 'Wrong Answer'],
  [{ run: { stdout: 'private', stderr: 'private', code: 1 } }, 'Runtime Error'],
  [{ run: { stdout: '', signal: 'SIGKILL', code: 124 } }, 'Time Limit Exceeded'],
] as const)('grades without exposing hidden output %j', async (body, status) => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));
  const result = await evaluateCodeAgainstTests('print(input())', [hidden]);
  expect(result.status).toBe(status);
  expect(JSON.stringify(result)).not.toContain('private');
});

it('treats a transport timeout as an outage, not a student timeout', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new Error(), {name: 'AbortError'})));
  expect((await evaluateCodeAgainstTests('print(1)', [hidden])).status).toBe('Evaluation Unavailable');
});

it('stops before exhausting the daily execution budget', async () => {
  const mock = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', mock);
  for (let i = 0; i < 145; i++) {
    expect((await evaluateCodeAgainstTests('', [hidden])).status).toBe('Evaluation Unavailable');
  }
  expect(mock.mock.calls.length).toBeGreaterThan(0);
  expect(mock.mock.calls.length).toBeLessThanOrEqual(140);
});
