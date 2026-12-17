// Run with npx vitest run pythonSandbox.test.mjs. No real VM is created.
import { afterEach, expect, it, vi } from 'vitest';
import { Sandbox } from '@vercel/sandbox';
import handler from './api/python.mjs';

vi.mock('@vercel/sandbox', () => ({ Sandbox: { create: vi.fn() } }));
const key = 'x'.repeat(32);
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

async function post(token, source = 'print(input())') {
  vi.stubEnv('PYTHON_SANDBOX_TOKEN', key);
  const res = { setHeader() {}, status(s) { this.code = s; return this; }, end() {}, json(b) { this.body = b; } };
  await handler({ method: 'POST', headers: { authorization: 'Bearer ' + token },
    body: { language: 'python', files: [{ content: source }], stdin: 'hello' } }, res);
  return res;
}
it('rejects invalid tokens and oversized code before creating a VM', async () => {
  expect((await post('bad')).code).toBe(401);
  expect((await post(key, 'a'.repeat(65537))).code).toBe(400);
  expect(Sandbox.create).not.toHaveBeenCalled();
});
it.each([0, 124, null])('isolates and stops a VM for status %s', async code => {
  const vm = { writeFiles: vi.fn(), stop: vi.fn(async () => {}),
    runCommand: vi.fn(async () => {
      if (code === null) throw Error('offline');
      return { exitCode: code, stdout: async () => 'hello', stderr: async () => '' };
    }) };
  Sandbox.create.mockResolvedValue(vm);
  const res = await post(key);
  expect(Sandbox.create).toHaveBeenCalledWith(expect.objectContaining({ networkPolicy: 'deny-all', persistent: false }));
  expect(vm.stop).toHaveBeenCalledOnce();
  expect(res.code).toBe(code === null ? 503 : 200);
  if (code === 124) expect(res.body.run.signal).toBe('SIGKILL');
  if (code === 0) expect(res.body.run.stdout).toBe('hello');
});
