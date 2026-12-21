/// <reference lib="webworker" />

interface Engine {
  globals: { set(name: string, value: string): void };
  runPythonAsync(source: string): Promise<string>;
}

let runtime: Promise<Engine> | undefined;
async function loadEngine() {
  const indexURL = new URL('/python-runtime/0.27.2/', self.location.origin)
    .href;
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
    steps, pending = [], {}
    truncated = False
    def preview(x, depth=0):
        t = type(x)
        if t is str:
            return repr(x[:64]) + ("…" if len(x)>64 else "")
        if t is int and x.bit_length()>512:
            return "<large integer>"
        if t in (int, float, complex, bool, type(None)):
            return repr(x)
        if depth < 2 and t in (list, tuple, dict, set):
            from itertools import islice
            left, right = ("[","]") if t is list else ("(",")") if t is tuple else ("{","}")
            if t is dict:
                parts = [preview(k,depth+1)+": "+preview(v,depth+1) for k,v in islice(x.items(),5)]
            else:
                parts = [preview(v,depth+1) for v in islice(x,5)]
            if len(x)>5: parts.append("…")
            if t is tuple and len(x)==1: parts.append("")
            if t is set and not x: return "set()"
            return (left+", ".join(parts)+right)[:120]
        return "<"+t.__name__[:40]+">"
    def trace(frame, event, arg):
        nonlocal truncated
        if frame.f_code.co_filename != "main.py": return None
        if event == "call": return trace
        key = id(frame)
        if event == "exception":
            if key in pending and arg[0] not in (StopIteration, GeneratorExit):
                pending[key][1] = arg[0].__name__
            return trace
        if event not in ("line","return"): return trace
        if key in pending:
            line, error = pending.pop(key)
            if len(steps)>=200:
                truncated = True
                sys.settrace(None)
                return None
            values = []
            for name,val in frame.f_locals.items():
                if type(name) is not str or name.startswith("__"): continue
                if len(values)>=12: break
                try: value = preview(val)
                except BaseException: value = "…"
                values.append([name[:64], value[:120]])
            steps.append(dict(line=line, scope=frame.f_code.co_name, values=values,
                output=out.getvalue()[:1600], error=error))
        if event=="line": pending[key]=[frame.f_lineno,""]
        return trace
    failure = ""
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            env = {"__name__": "__main__", "__file__": "main.py"}
            if _visual == "yes": sys.settrace(trace)
            exec(compile(source, "main.py", "exec", dont_inherit=True), env)
    except BaseException as exc:
        frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "main.py"]
        line = getattr(exc, "lineno", None) or (frames[-1].lineno if frames else None)
        reason = getattr(exc, "msg", None) or str(exc)
        failure = (f"Line {line} · " if line else "") + type(exc).__name__ + ": " + reason[:1500]
    finally:
        if _visual == "yes": sys.settrace(None)
        sys.stdin = previous
    return json.dumps(dict(steps=steps,truncated=truncated,ok=not failure, stdout=out.getvalue(), stderr=err.getvalue()+failure))
_practice(_source, _stdin)
`;

self.onmessage = async ({
  data,
}: MessageEvent<{
  id: string;
  code: string;
  stdin: string;
  visual?: boolean;
  warmup?: boolean;
}>) => {
  const { id, code, stdin } = data;
  let ready = false;
  try {
    const py = await (runtime ??= loadEngine());
    ready = true;
    if (data.warmup) {
      self.postMessage({ id, phase: 'warmed' });
      return;
    }
    self.postMessage({ id, phase: 'running' });
    const start = performance.now();
    py.globals.set('_visual', data.visual ? 'yes' : 'no');
    py.globals.set('_source', code);
    py.globals.set('_stdin', stdin.replace(/\r\n?/g, '\n'));
    const result = JSON.parse(await py.runPythonAsync(execute));
    self.postMessage({
      id,
      ...result,
      executionTimeMs: Math.round(performance.now() - start),
    });
  } catch {
    runtime = undefined;
    self.postMessage({
      id,
      phase: 'failed',
      stderr: ready
        ? 'Python stopped unexpectedly. Run again to restart it.'
        : 'Python could not load. Check your connection and press Run Code to retry.',
    });
  }
};
