import { record } from '../../utils/practice';
import { useAuthStore } from '../../stores/useAuthStore';
import { PythonTutor } from './PythonTutor';
import { TracePanel, pill, type Replay } from './TracePanel';
import { PlaygroundTools } from './PlaygroundTools';
import type { EditorView } from '@codemirror/view';
import { pythonError } from '../../utils/quizInput';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { Play, RotateCcw, Send, Terminal } from 'lucide-react';
import { limitedNetwork } from '../../utils/navigation';
import { isBackendApiConfigured } from '../../services/apiClient';

const extensions = [python()];
const CodeMirror = lazy(() => import('@uiw/react-codemirror'));

interface PythonCodeEditorProps {
  playground?: boolean;
  initialStdin?: string;
  initialCode?: string;
  immutablePrefix?: string;
  value?: string;
  onChange?: (code: string) => void;
  onRunOfficialSample?: (code: string) => Promise<{
    stdout: string;
    stderr: string;
    status: string;
  }>;
  onSubmitOfficial?: (code: string) => Promise<{
    stdout: string;
    stderr: string;
    status: string;
    passedTests?: number;
    totalTests?: number;
  }>;
  showOfficialSubmit?: boolean;
}

export function PythonCodeEditor({
  playground = false,
  initialStdin = '',
  initialCode = '# Write your Python code here\nprint("Hello, Python Mama!")\n',
  immutablePrefix,
  value,
  onChange,
  onSubmitOfficial,
  showOfficialSubmit = false,
}: PythonCodeEditorProps) {
  const [internalCode, setInternalCode] = useState(initialCode);
  const code = value !== undefined ? value : internalCode;

  const [stdinText, setStdinText] = useState(initialStdin);
  const [stdout, setStdout] = useState('');
  const [stderr, setStderr] = useState('');
  const [statusLabel, setStatusLabel] = useState<string>('Ready');
  const [running, setRunning] = useState(false);

  const [trace, setTrace] = useState<Replay | null>(null);
  const [expanded, expand] = useState(false);
  const [testing, setTesting] = useState(false);
  const editor = useRef<EditorView | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false);
    };
    window.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = old;
      window.removeEventListener('keydown', escape);
    };
  }, [expanded]);
  const [auto, setAuto] = useState(false);
  const [practice, setPractice] = useState(false);
  const lastRun = useRef<{ code: string; input: string } | null>(null);
  const nextRun = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);
  const workerRef = useRef<Worker | null>(null);
  const workerReady = useRef(false);

  // Opening the playground indicates intent to run code. Warm the same worker
  // on a good connection while the student types, not on unrelated pages.
  useEffect(() => {
    if (!playground || limitedNetwork() || typeof Worker === 'undefined') return;
    const timer = window.setTimeout(() => {
      if (workerRef.current) return;
      try {
        const worker = new Worker(new URL('../../workers/pyodide.worker.ts', import.meta.url), { type: 'module' });
        workerRef.current = worker;
        const discard = () => {
          if (workerRef.current !== worker) return;
          worker.terminate();
          workerRef.current = null;
          workerReady.current = false;
        };
        worker.onmessage = ({ data }) => {
          if (workerRef.current !== worker || data.id !== 'warmup') return;
          if (data.phase === 'warmed') workerReady.current = true;
          if (data.phase === 'failed') discard();
        };
        worker.onerror = worker.onmessageerror = discard;
        worker.postMessage({ id: 'warmup', code: '', stdin: '', warmup: true });
      } catch {
        workerRef.current?.terminate();
        workerRef.current = null;
        workerReady.current = false;
      }
    }, 750);
    return () => window.clearTimeout(timer);
  }, [playground]);

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
      workerRef.current?.terminate();
      workerRef.current = null;
      workerReady.current = false;
    };
  }, []);

  const handleCodeChange = (next: string) => {
    if (immutablePrefix && !next.startsWith(immutablePrefix)) {
      return;
    }
    if (value === undefined) setInternalCode(next);
    onChange?.(next);
  };

  const handleReset = () => {
    setAuto(false);
    setTrace(null);
    lastRun.current = null;
    if (value === undefined) setInternalCode(initialCode);
    setStdinText(initialStdin);
    onChange?.(initialCode);
    setStdout('');
    setStderr('');
    setStatusLabel('Reset');
  };

  const stop = useCallback((status: string, message = '') => {
    window.clearTimeout(timerRef.current);
    workerRef.current?.terminate();
    workerRef.current = null;
    workerReady.current = false;
    setRunning(false);
    setPractice(false);
    setStatusLabel(status);
    setStderr(message);
  }, []);

  const handleRunPractice = useCallback(
    (visual = false) => {
      if (running || testing) return;
      setTrace(null);
      if (visual) setAuto(false);
      lastRun.current = { code, input: stdinText };
      setStdout('');
      setStderr('');
      if (!code.trim()) {
        setStatusLabel('Ready');
        setStderr('Write some Python first. Try print("Hello").');
        return;
      }
      setRunning(true);
      setPractice(true);
      setStatusLabel(workerReady.current ? 'Running…' : 'Loading Python…');
      try {
        const worker = (workerRef.current ??= new Worker(
          new URL('../../workers/pyodide.worker.ts', import.meta.url),
          { type: 'module' },
        ));
        const id = String(++nextRun.current);
        timerRef.current = window.setTimeout(
          () =>
            stop(
              'Load timeout',
              'Python took too long to load. Check your connection and retry.',
            ),
          90000,
        );
        worker.onmessage = ({ data }) => {
          if (workerRef.current !== worker || data.id !== id) return;
          window.clearTimeout(timerRef.current);
          if (data.phase === 'running') {
            workerReady.current = true;
            setStatusLabel('Running…');
            timerRef.current = window.setTimeout(
              () =>
                stop(
                  'Time limit',
                  'Stopped after 8 seconds. Check for an endless loop.',
                ),
              8000,
            );
            return;
          }
          if (data.phase === 'failed') return stop('Retry', data.stderr);
          setRunning(false);
          setPractice(false);
          if (visual) {
            setTrace({ steps: data.steps ?? [], truncated: data.truncated });
            requestAnimationFrame(() =>
              panel.current?.scrollIntoView({ block: 'nearest' }),
            );
          }
          if (
            playground &&
            !data.ok &&
            editor.current &&
            editor.current.state.doc.toString() === code
          ) {
            const n = Number(/^Line (\d+)/.exec(data.stderr)?.[1]);
            if (n > 0 && n <= editor.current.state.doc.lines) {
              const line = editor.current.state.doc.line(n);
              editor.current.dispatch({
                selection: { anchor: line.from, head: line.to },
                scrollIntoView: true,
              });
            }
          }
          if (playground && data.ok) record(useAuthStore.getState().user?.id);
          setStdout(data.stdout);
          setStderr(data.ok ? data.stderr : pythonError(data.stderr));
          setStatusLabel(
            data.ok
              ? 'Executed in ' + data.executionTimeMs + 'ms'
              : 'Check your code',
          );
        };
        worker.onerror = worker.onmessageerror = () => {
          if (workerRef.current === worker)
            stop('Retry', 'Python could not start. Press Run Code to retry.');
        };
        worker.postMessage({ id, code, stdin: stdinText, visual });
      } catch {
        stop(
          'Retry',
          'Could not start Python. Open this page in a recent browser and retry.',
        );
      }
    },
    [code, stdinText, running, stop, testing, playground],
  );

  const changed =
    !!lastRun.current &&
    (lastRun.current.code !== code || lastRun.current.input !== stdinText);
  useEffect(() => {
    if (!auto || running || !code.trim() || !changed) return;
    const timer = window.setTimeout(handleRunPractice, 950);
    return () => window.clearTimeout(timer);
  }, [auto, running, code, changed, handleRunPractice]);

  const handleOfficialSubmit = async () => {
    if (!onSubmitOfficial || running) return;
    setAuto(false);
    setRunning(true);
    lastRun.current = { code, input: stdinText };
    setStdout('');
    setStderr('');
    setStatusLabel('Submitting to isolated sandbox...');
    try {
      const res = await onSubmitOfficial(code);
      setStdout(res.stdout);
      setStderr(res.stderr);
      setStatusLabel(
        res.totalTests
          ? `${res.status} (${res.passedTests ?? 0}/${res.totalTests} tests)`
          : res.status,
      );
    } catch (err) {
      setStatusLabel('Evaluation Unavailable');
      setStderr(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-[9999] overflow-auto bg-[#080F20] pb-20'
          : 'rounded-3xl border border-white/10 bg-[#080F20] overflow-hidden shadow-xl'
      }
    >
      {playground && (
        <PlaygroundTools
          code={code}
          stdin={stdinText}
          expanded={expanded}
          expand={() => expand(!expanded)}
          busy={running || testing}
          onBusy={(v) => {
            setTesting(v);
            if (v) setAuto(false);
          }}
          load={(v, input) => {
            setAuto(false);
            setTrace(null);
            lastRun.current = null;
            setStdout('');
            setStderr('');
            setStatusLabel('Ready');
            handleCodeChange(v);
            setStdinText(input);
          }}
        />
      )}
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101C30] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
          <Terminal className="h-4 w-4" />
          <span>Python 3 Editor</span>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-normal text-slate-300">
            {changed && !running ? 'Edited' : statusLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={running || testing}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => handleRunPractice()}
            disabled={running || testing}
            className="inline-flex items-center gap-1.5 rounded-full pm-btn-blue px-4 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Running...' : 'Run Code'}
          </button>
          {playground && (
            <button
              type="button"
              disabled={running || testing}
              className="rounded-full pm-btn-yellow px-4 py-2 text-xs font-bold disabled:opacity-50"
              onClick={() => handleRunPractice(true)}
            >
              Visualize
            </button>
          )}
          {practice && (
            <button
              type="button"
              className="rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white"
              onClick={() => {
                setAuto(false);
                stop('Stopped');
              }}
            >
              Stop
            </button>
          )}
          {showOfficialSubmit && (
            <button
              type="button"
              onClick={handleOfficialSubmit}
              disabled={running || !isBackendApiConfigured()}
              title={
                isBackendApiConfigured()
                  ? 'Submit for isolated sandbox grading'
                  : 'Configure VITE_API_BASE_URL + PYTHON_SANDBOX_URL for official grading'
              }
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-4 py-1.5 text-xs font-bold disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              Official Submit
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-slate-300">
        <span>main.py · Ctrl / ⌘ + Enter to run</span>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            disabled={testing || (running && !practice)}
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              if (e.target.checked && !running) handleRunPractice();
            }}
          />{' '}
          Auto-run after typing
        </label>
        <span className="w-full">
          Run Code uses your editor and input. It never submits a quiz answer.
        </span>
      </div>
      {/* CodeMirror 6 */}
      <div
        className="text-sm"
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            handleRunPractice();
          }
        }}
      >
        <Suspense
          fallback={
            <div className="p-4 font-mono text-xs text-slate-400">
              Loading Python editor...
            </div>
          }
        >
          <CodeMirror
            value={code}
            height={expanded ? '48dvh' : '260px'}
            editable={!testing}
            onCreateEditor={(v) => {
              editor.current = v;
            }}
            theme={oneDark}
            extensions={extensions}
            onChange={handleCodeChange}
            basicSetup={{
              lineNumbers: true,
              autocompletion: true,
              bracketMatching: true,
              indentOnInput: true,
            }}
          />
        </Suspense>
      </div>

      {playground && (
        <div className="flex gap-1 overflow-x-auto p-2">
          {[
            '    ',
            '(',
            ')',
            ':',
            '=',
            '"',
            "'",
            '[',
            ']',
            '+',
            '-',
            '*',
            '/',
            '%',
            '#',
            '_',
          ].map((k) => (
            <button
              type="button"
              className={pill + ' shrink-0 font-mono'}
              key={k}
              disabled={testing}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const v = editor.current;
                if (v) {
                  v.dispatch(v.state.replaceSelection(k));
                  v.focus();
                }
              }}
            >
              {k.trim() || 'Indent'}
            </button>
          ))}
        </div>
      )}
      <div ref={panel} className="scroll-mt-24">
        {trace && !changed && <TracePanel trace={trace} code={code} />}
      </div>
      {/* Sample Input & Consoles */}
      <div className="grid gap-3 border-t border-white/10 bg-[#070D1B] p-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Sample Stdin · one line per input()
          </label>
          <textarea
            aria-label="Sample Stdin"
            value={stdinText}
            onChange={(e) => setStdinText(e.target.value)}
            rows={3}
            spellCheck={false}
            placeholder="10&#10;5"
            className="w-full rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-xs text-white placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none"
          />
        </div>

        <div>
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Output Console
          </span>
          <pre
            aria-live="polite"
            className="min-h-24 max-h-64 overflow-auto rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-xs text-emerald-200 whitespace-pre-wrap"
          >
            {changed
              ? 'Code or input changed. Run again for the latest output.'
              : running
                ? statusLabel
                : stdout ||
                  (statusLabel.startsWith('Executed')
                    ? 'No output. Use print() to display a value.'
                    : '(no output yet)')}
          </pre>
        </div>

        {stderr && !changed && (
          <div className="sm:col-span-2">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-rose-400">
              Error Console
            </span>
            <pre
              aria-live="polite"
              className="min-h-24 max-h-64 overflow-auto rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-xs text-rose-300 whitespace-pre-wrap"
            >
              {stderr}
            </pre>
          </div>
        )}
      </div>
      {playground && <PythonTutor code={code} trace={changed ? null : trace}
        ran={!!lastRun.current && !changed && !running}
        output={changed || running ? '' : stdout} error={changed || running ? '' : stderr} />}
    </div>
  );
}
