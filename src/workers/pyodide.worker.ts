/// <reference lib="webworker" />

interface Engine {
  globals: { set(name: string, value: string): void };
  runPythonAsync(source: string): Promise<string>;
}

let runtime: Promise<Engine> | undefined;
async function loadEngine() {
  const indexURL = new URL('/python-runtime/0.27.2/', self.location.origin).href;
  const url = indexURL + 'pyodide.mjs';
  const mod = await import(/* @vite-ignore */ url);
  return mod.loadPyodide({ indexURL }) as Promise<Engine>;
}

// Pass source as data. Each run gets fresh names and text streams, including
// writes without a trailing newline. Never pass student code to the grader here.
const execute = `
import io, sys, json, traceback, contextlib
def _practice(source, data):
    class Console(io.StringIO):
        def write(self, text):
            if self.tell() + len(text) > 64000:
                raise BufferError("Output limit reached. Print fewer values.")
            return super().write(text)
    out, err = Console(), Console()
    previous = sys.stdin
    sys.stdin = io.StringIO(data)
    failure = ""
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            env = {"__name__": "__main__", "__file__": "main.py"}
            exec(compile(source, "main.py", "exec", dont_inherit=True), env)
    except BaseException as exc:
        frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "main.py"]
        line = getattr(exc, "lineno", None) or (frames[-1].lineno if frames else None)
        reason = getattr(exc, "msg", None) or str(exc)
        failure = (f"Line {line} · " if line else "") + type(exc).__name__ + ": " + reason[:1500]
    finally:
        sys.stdin = previous
    return json.dumps(dict(ok=not failure, stdout=out.getvalue(), stderr=err.getvalue()+failure))
_practice(_source, _stdin)
`;

self.onmessage = async ({ data }: MessageEvent<{id:string; code:string; stdin:string}>) => {
  const { id, code, stdin } = data;
  let ready = false;
  try {
    const py = await (runtime ??= loadEngine());
    ready = true;
    self.postMessage({ id, phase: 'running' });
    const start = performance.now();
    py.globals.set('_source', code);
    py.globals.set('_stdin', stdin.replace(/\r\n?/g, '\n'));
    const result = JSON.parse(await py.runPythonAsync(execute));
    self.postMessage({ id, ...result, executionTimeMs: Math.round(performance.now() - start) });
  } catch {
    runtime = undefined;
    self.postMessage({ id, phase: 'failed', stderr: ready
      ? 'Python stopped unexpectedly. Run again to restart it.'
      : 'Python could not load. Check your connection and press Run Code to retry.' });
  }
};
