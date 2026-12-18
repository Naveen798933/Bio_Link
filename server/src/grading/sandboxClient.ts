import { isPythonSandboxConfigured, serverEnv } from '../config/env.js';
import type { CodingEvaluationResult, TestCase } from '../types/models.js';

const MAX_OUTPUT_BYTES = 16_384;
const vercelRunner = serverEnv.pythonSandboxUrl.endsWith('/api/python');
const SANDBOX_TIMEOUT_MS = vercelRunner ? 14_000 : 4_000;
// Per-process safety margin. Restarts reset this counter. Hobby enforces the account limit.
let day = 0;
let requests = 0;
let active = 0;
function reserveExecution() {
  const now = Math.floor(Date.now() / 86_400_000);
  if (now !== day) {
    day = now;
    requests = 0;
  }
  if (active >= 4 || requests >= 140) return false;
  requests++;
  active++;
  return true;
}

function normalizeOutput(raw: string, normalizeWhitespace = true): string {
  const normalizedNewlines = raw.replace(/\r\n/g, '\n');
  if (!normalizeWhitespace) return normalizedNewlines;
  return normalizedNewlines
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/**
 * Dispatches code execution strictly to an isolated external Python sandbox
 * (e.g. Piston / Judge0 compatible endpoint configured via PYTHON_SANDBOX_URL).
 * Never executes student code inside the main Node.js server process.
 */
export async function executeInIsolatedSandbox(
  sourceCode: string,
  stdin: string,
  timeoutMs = SANDBOX_TIMEOUT_MS
): Promise<{
  ok: boolean;
  status: CodingEvaluationResult['status'];
  stdout: string;
  stderr: string;
  executionTimeMs: number;
}> {
  if (!isPythonSandboxConfigured()) {
    return {
      ok: false,
      status: 'Evaluation Unavailable',
      stdout: '',
      stderr:
        'Official server-side Python execution sandbox (PYTHON_SANDBOX_URL) is not configured.',
      executionTimeMs: 0,
    };
  }

  if (vercelRunner && (!serverEnv.pythonSandboxUrl.startsWith('https://') ||
      serverEnv.pythonSandboxToken.length < 32 || !reserveExecution())) {
    return {
      ok: false, status: 'Evaluation Unavailable', stdout: '',
      stderr: 'Runner unavailable or usage limit reached.', executionTimeMs: 0,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();

  try {
    const response = await fetch(serverEnv.pythonSandboxUrl, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        ...(serverEnv.pythonSandboxToken
          ? { Authorization: `Bearer ${serverEnv.pythonSandboxToken}` }
          : {}),
      },
      body: JSON.stringify({
        language: 'python',
        version: vercelRunner ? 'default' : '3.10.0',
        files: [{ name: 'main.py', content: sourceCode }],
        stdin,
        run_timeout: 3000,
        compile_timeout: 3000,
        run_memory_limit: 128_000_000,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: 'Evaluation Unavailable',
        stdout: '',
        stderr: `Sandbox responded with HTTP ${response.status}`,
        executionTimeMs: Date.now() - started,
      };
    }

    const data = (await response.json()) as {
      run?: {
        stdout?: string;
        stderr?: string;
        code?: number | null;
        signal?: string | null;
      };
    };

    if (typeof data.run?.stdout !== 'string' ||
        (data.run.stderr != null && typeof data.run.stderr !== 'string') ||
        (!Number.isInteger(data.run.code) && !data.run.signal)) {
      throw new Error('Invalid runner response');
    }
    const stdout = data.run.stdout;
    const stderr = data.run?.stderr ?? '';
    const code = data.run.code;
    const signal = data.run?.signal ?? null;

    if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) {
      return {
        ok: false,
        status: 'Output Limit Exceeded',
        stdout: stdout.slice(0, 1024),
        stderr: 'Output exceeded maximum allowed size.',
        executionTimeMs: Date.now() - started,
      };
    }

    if (signal === 'SIGKILL' || signal === 'SIGTERM') {
      return {
        ok: false,
        status: 'Time Limit Exceeded',
        stdout,
        stderr: stderr || 'Execution timed out.',
        executionTimeMs: Date.now() - started,
      };
    }

    if (stderr.includes('MemoryError')) {
      return {
        ok: false,
        status: 'Memory Limit Exceeded',
        stdout,
        stderr,
        executionTimeMs: Date.now() - started,
      };
    }

    if (stderr.includes('SyntaxError') || stderr.includes('IndentationError')) {
      return {
        ok: false,
        status: 'Syntax Error',
        stdout,
        stderr,
        executionTimeMs: Date.now() - started,
      };
    }

    if (code !== 0 || signal) {
      return {
        ok: false,
        status: 'Runtime Error',
        stdout,
        stderr,
        executionTimeMs: Date.now() - started,
      };
    }

    return {
      ok: true,
      status: 'Accepted',
      stdout,
      stderr,
      executionTimeMs: Date.now() - started,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        status: 'Evaluation Unavailable',
        stdout: '',
        stderr: 'Sandbox request timed out.',
        executionTimeMs: Date.now() - started,
      };
    }
    return {
      ok: false,
      status: 'Evaluation Unavailable',
      stdout: '',
      stderr: 'Could not reach isolated Python execution service.',
      executionTimeMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
    if (vercelRunner) active--;
  }
}

export async function evaluateCodeAgainstTests(
  sourceCode: string,
  testCases: TestCase[],
  immutablePrefix?: string
): Promise<CodingEvaluationResult> {
  if (immutablePrefix && !sourceCode.startsWith(immutablePrefix)) {
    return {
      status: 'Wrong Answer',
      passedTests: 0,
      totalTests: testCases.length,
      stdout: '',
      stderr: 'Immutable starter-code prefix was modified.',
      executionTimeMs: 0,
    };
  }

  if (!isPythonSandboxConfigured()) {
    return {
      status: 'Evaluation Unavailable',
      passedTests: 0,
      totalTests: testCases.length,
      stdout: '',
      stderr:
        'Official server-side Python execution sandbox is not configured. Use browser Practice Mode or configure PYTHON_SANDBOX_URL.',
      executionTimeMs: 0,
    };
  }

  if (!testCases.length) {
    return { status: 'Evaluation Unavailable', passedTests: 0, totalTests: 0,
      stdout: '', stderr: 'No tests configured.', executionTimeMs: 0 };
  }
  const deadline = Date.now() + 22_000;
  let passedTests = 0;
  let totalTime = 0;
  let lastStdout = '';
  let lastStderr = '';
  const results: NonNullable<CodingEvaluationResult['testResults']> = [];

  for (const tc of testCases) {
    if (vercelRunner && Date.now() + 1000 > deadline) {
      return { status: 'Evaluation Unavailable', passedTests, totalTests: testCases.length,
        stdout: '', stderr: 'Grading window exceeded.', executionTimeMs: totalTime };
    }
    const run = await executeInIsolatedSandbox(
      sourceCode, tc.stdin,
      vercelRunner ? Math.min(SANDBOX_TIMEOUT_MS, deadline - Date.now()) : SANDBOX_TIMEOUT_MS
    );
    totalTime += run.executionTimeMs;
    lastStdout = tc.isHidden ? '' : run.stdout;
    lastStderr = tc.isHidden ? '' : run.stderr;

    if (!run.ok) {
      return {
        status: run.status,
        passedTests,
        totalTests: testCases.length,
        stdout: lastStdout,
        stderr: lastStderr,
        executionTimeMs: totalTime,
      };
    }

    const actual = normalizeOutput(run.stdout, tc.normalizeWhitespace ?? true);
    const expected = normalizeOutput(
      tc.expectedOutput,
      tc.normalizeWhitespace ?? true
    );
    const passed = actual === expected;
    if (passed) passedTests++;

    results.push({
      testId: tc.id,
      passed,
      actualOutput: tc.isHidden ? undefined : actual,
      expectedOutput: tc.isHidden ? undefined : expected,
      isHidden: tc.isHidden,
    });
  }

  return {
    status: passedTests === testCases.length ? 'Accepted' : 'Wrong Answer',
    passedTests,
    totalTests: testCases.length,
    stdout: lastStdout,
    stderr: lastStderr,
    executionTimeMs: totalTime,
    testResults: results,
  };
}
