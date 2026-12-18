import { pythonError } from '../../utils/quizInput';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { Play, RotateCcw, Send, Terminal } from 'lucide-react';
import { isBackendApiConfigured } from '../../services/apiClient';

const CodeMirror = lazy(() => import('@uiw/react-codemirror'));

interface PythonCodeEditorProps {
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

  const timerRef = useRef<number | undefined>(undefined);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
      workerRef.current?.terminate();
      workerRef.current = null;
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
    if (value === undefined) setInternalCode(initialCode);
    setStdinText(initialStdin);
    onChange?.(initialCode);
    setStdout('');
    setStderr('');
    setStatusLabel('Reset');
  };

  const handleRunPractice = () => {
    setRunning(true);
    setStatusLabel('Loading Python runtime...');
    setStdout('');
    setStderr('');

    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL('../../workers/pyodide.worker.ts', import.meta.url),
        { type: 'module' }
      );
    }

    const requestId = `${Date.now()}-${Math.random()}`;
    const timeout = window.setTimeout(() => {
      workerRef.current?.terminate();
      workerRef.current = null;
      setRunning(false);
      setStatusLabel('Time Limit Exceeded');
      setStderr('Execution exceeded 8 seconds and was terminated.');
    }, 8000);

    timerRef.current = timeout;
    workerRef.current.onmessage = (
      e: MessageEvent<{
        id: string;
        ok: boolean;
        stdout: string;
        stderr: string;
        executionTimeMs: number;
      }>
    ) => {
      if (e.data.id !== requestId) return;
      window.clearTimeout(timeout);
      setRunning(false);
      setStdout(e.data.stdout);
      setStderr(e.data.ok ? e.data.stderr : pythonError(e.data.stderr));
      setStatusLabel(
        e.data.ok
          ? `Executed in ${e.data.executionTimeMs}ms`
          : 'Runtime / Syntax Error'
      );
    };

    workerRef.current.onerror = () => {
      window.clearTimeout(timeout);
      setRunning(false);
      setStatusLabel('Worker Error');
      setStderr('Failed to execute Python in browser Web Worker.');
    };

    workerRef.current.postMessage({
      id: requestId,
      code,
      stdin: stdinText,
    });
  };

  const handleOfficialSubmit = async () => {
    if (!onSubmitOfficial) return;
    setRunning(true);
    setStatusLabel('Submitting to isolated sandbox...');
    try {
      const res = await onSubmitOfficial(code);
      setStdout(res.stdout);
      setStderr(res.stderr);
      setStatusLabel(
        res.totalTests
          ? `${res.status} (${res.passedTests ?? 0}/${res.totalTests} tests)`
          : res.status
      );
    } catch (err) {
      setStatusLabel('Evaluation Unavailable');
      setStderr(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-3xl border border-white/10 bg-[#080F20] overflow-hidden shadow-xl">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101C30] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
          <Terminal className="h-4 w-4" />
          <span>Python 3 Editor</span>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-normal text-slate-300">
            {statusLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={running}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleRunPractice}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-full pm-btn-blue px-4 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Running...' : 'Run Code'}
          </button>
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

      {/* CodeMirror 6 */}
      <div className="text-xs sm:text-sm">
        <Suspense
          fallback={
            <div className="p-4 font-mono text-xs text-slate-400">
              Loading Python editor...
            </div>
          }
        >
          <CodeMirror
            value={code}
            height="220px"
            theme={oneDark}
            extensions={[python()]}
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

      {/* Sample Input & Consoles */}
      <div className="grid gap-3 border-t border-white/10 bg-[#070D1B] p-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Sample Stdin (one input per line)
          </label>
          <textarea
            aria-label="Sample Stdin"
            value={stdinText}
            onChange={(e) => setStdinText(e.target.value)}
            rows={3}
            placeholder="e.g.&#10;10&#10;5"
            className="w-full rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-xs text-white placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none"
          />
        </div>

        <div>
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Output Console
          </span>
          <pre className="h-20 overflow-auto rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-xs text-emerald-200 whitespace-pre-wrap">
            {stdout || '(no output yet)'}
          </pre>
        </div>

        <div>
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-rose-400">
            Error Console
          </span>
          <pre className="h-20 overflow-auto rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-xs text-rose-300 whitespace-pre-wrap">
            {stderr || '(no errors)'}
          </pre>
        </div>
      </div>
    </div>
  );
}
