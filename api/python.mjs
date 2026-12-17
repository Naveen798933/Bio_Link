import { timingSafeEqual } from 'node:crypto';
import { Sandbox } from '@vercel/sandbox';

// One ephemeral VM per input. Never send expected answers or service keys.
const command = [
  'ulimit -c 0 -f 32 -v 125000 -t 3 || exit 125',
  'timeout -k 1s 3s env -i PATH=/usr/local/bin:/usr/bin:/bin python3 -I -B main.py < input > out 2> err',
  'status=$?',
  'head -c 16385 out',
  'head -c 16385 err >&2',
  'exit "$status"',
].join('\n');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const key = process.env.PYTHON_SANDBOX_TOKEN;
  if (!key || key.length < 32) return res.status(503).end();
  const provided = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from('Bearer ' + key);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return res.status(401).end();
  }
  const { language, files, stdin = '' } = req.body || {};
  const source = files?.[0]?.content;
  if (language !== 'python' || typeof source !== 'string' || typeof stdin !== 'string' ||
      Buffer.byteLength(source) > 65536 || Buffer.byteLength(stdin) > 65536) {
    return res.status(400).end();
  }
  let vm;
  try {
    const signal = AbortSignal.timeout(10000);
    vm = await Sandbox.create({ persistent: false, networkPolicy: 'deny-all', timeout: 12000, signal });
    await vm.writeFiles([
      { path: 'main.py', content: Buffer.from(source) },
      { path: 'input', content: Buffer.from(stdin) },
    ], { signal });
    const result = await vm.runCommand('bash', ['-c', command], { signal });
    const code = result.exitCode;
    if (!Number.isInteger(code) || [125, 126, 127].includes(code)) return res.status(503).end();
    const stdout = await result.stdout();
    const stderr = await result.stderr();
    return res.status(200).json({ run: {
      stdout, stderr, code, signal: [124, 137, 143].includes(code) ? 'SIGKILL' : null,
    } });
  } catch {
    return res.status(503).end();
  } finally {
    if (vm) await vm.stop({ signal: AbortSignal.timeout(1500) }).catch(() => {});
  }
}
