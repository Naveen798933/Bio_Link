/// <reference lib="webworker" />
import { inputLines } from '../utils/quizInput';

interface WorkerRunRequest {
  id: string;
  code: string;
  stdin: string;
}

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (options: { batched: (msg: string) => void }) => void;
  setStderr: (options: { batched: (msg: string) => void }) => void;
  globals: {
    set: (key: string, value: unknown) => void;
  };
}

let pyodidePromise: Promise<PyodideInstance> | null = null;

async function getPyodide(): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      const pyodideUrl =
        'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.mjs';
      const mod = (await import(/* @vite-ignore */ pyodideUrl)) as {
        loadPyodide: (cfg: { indexURL: string }) => Promise<PyodideInstance>;
      };
      return mod.loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/',
      });
    })();
  }
  return pyodidePromise;
}

self.onmessage = async (event: MessageEvent<WorkerRunRequest>) => {
  const { id, code, stdin } = event.data;
  const started = performance.now();
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];

  try {
    const pyodide = await getPyodide();
    pyodide.setStdout({
      batched: (msg: string) => stdoutLines.push(msg),
    });
    pyodide.setStderr({
      batched: (msg: string) => stderrLines.push(msg),
    });

    const lines = inputLines(stdin);
    pyodide.globals.set('__pm_stdin_lines', lines);

    await pyodide.runPythonAsync(`
import builtins
_pm_iter = iter(__pm_stdin_lines)
def _pm_input(prompt=""):
    if prompt:
        print(prompt, end="")
    try:
        return next(_pm_iter)
    except StopIteration:
        raise EOFError("EOF when reading a line")
builtins.input = _pm_input
`);

    await pyodide.runPythonAsync(code);

    self.postMessage({
      id,
      ok: true,
      stdout: stdoutLines.join('\n'),
      stderr: stderrLines.join('\n'),
      executionTimeMs: Math.round(performance.now() - started),
    });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      stdout: stdoutLines.join('\n'),
      stderr:
        stderrLines.join('\n') ||
        (err instanceof Error ? err.message : String(err)),
      executionTimeMs: Math.round(performance.now() - started),
    });
  }
};
