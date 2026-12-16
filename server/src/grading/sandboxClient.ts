import { isPythonSandboxConfigured, serverEnv } from '../config/env.js';
import type { CodingEvaluationResult, TestCase } from '../types/models.js';

const MAX_OUTPUT_BYTES = 16_384;
const SANDBOX_TIMEOUT_MS = 4000;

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
  stdin: string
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SANDBOX_TIMEOUT_MS);
  const started = Date.now();

  try {
    const response = await fetch(serverEnv.pythonSandboxUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(serverEnv.pythonSandboxToken
          ? { Authorization: `Bearer ${serverEnv.pythonSandboxToken}` }
          : {}),
      },
      body: JSON.stringify({
        language: 'python',
        version: '3.10.0',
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

    const stdout = data.run?.stdout ?? '';
    const stderr = data.run?.stderr ?? '';
    const code = data.run?.code ?? 0;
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

    if (code !== 0) {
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
        status: 'Time Limit Exceeded',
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

  let passedTests = 0;
  let totalTime = 0;
  let lastStdout = '';
  let lastStderr = '';
  const results: NonNullable<CodingEvaluationResult['testResults']> = [];

  for (const tc of testCases) {
    const run = await executeInIsolatedSandbox(sourceCode, tc.stdin);
    totalTime += run.executionTimeMs;
    lastStdout = run.stdout;
    lastStderr = run.stderr;

    if (!run.ok) {
      return {
        status: run.status,
        passedTests,
        totalTests: testCases.length,
        stdout: run.stdout,
        stderr: run.stderr,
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
