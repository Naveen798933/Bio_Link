import { useEffect, useRef, useState } from 'react';
import { pill } from './TracePanel';
import { safeGetLocalStorage } from '../../utils/storage';

type FileData = { name: string; code: string; stdin: string };
const cache = 'pm_playground_files_v1';
const field =
  'min-w-0 rounded-lg border border-white/15 bg-[#070d1b] p-2 text-xs text-white';
export function PlaygroundTools({
  code,
  stdin,
  load,
  busy,
  onBusy,
  expand,
  expanded,
}: {
  code: string;
  stdin: string;
  load: (code: string, input: string) => void;
  busy: boolean;
  onBusy: (v: boolean) => void;
  expand: () => void;
  expanded: boolean;
}) {
  const [files, setFiles] = useState(() =>
    safeGetLocalStorage<FileData[]>(cache, []),
  );
  const [name, setName] = useState('main');
  const [message, tell] = useState('');
  const [url, setUrl] = useState('');
  const [cases, setCases] = useState([{ input: stdin, expected: '' }]);
  const [results, setResults] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const ref = useRef<Worker | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setResults([]);
    setUrl('');
    tell('');
  }, [code]);
  useEffect(
    () => () => {
      ref.current?.terminate();
      clearTimeout(timer.current);
    },
    [],
  );
  const filename = name.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'main';
  function save() {
    if (
      files.some((f) => f.name === filename) &&
      !window.confirm('Replace ' + filename + '.py on this device?')
    )
      return;
    const next = [
      { name: filename, code, stdin },
      ...files.filter((f) => f.name !== filename),
    ];
    try {
      localStorage.setItem(cache, JSON.stringify(next));
      setFiles(next);
      tell(filename + '.py saved in this browser.');
    } catch {
      tell('Storage unavailable. Download a copy instead.');
    }
  }
  function finish() {
    clearTimeout(timer.current);
    ref.current?.terminate();
    ref.current = null;
    setTesting(false);
    onBusy(false);
  }
  function runTests() {
    if (ref.current || busy) return;
    setResults([]);
    setTesting(true);
    onBusy(true);
    tell('Loading Python…');
    try {
      const w = new Worker(
        new URL('../../workers/pyodide.worker.ts', import.meta.url),
        { type: 'module' },
      );
      ref.current = w;
      let i = 0;
      function fail() {
        if (ref.current !== w) return;
        finish();
        tell('Test stopped. Check the connection or an endless loop.');
      }
      function start() {
        timer.current = window.setTimeout(fail, 60000);
        w.postMessage({ id: String(i), code, stdin: cases[i].input });
      }
      w.onerror = w.onmessageerror = fail;
      w.onmessage = ({ data }) => {
        if (ref.current !== w || data.id !== String(i)) return;
        clearTimeout(timer.current);
        if (data.phase === 'running') {
          tell('Running case ' + (i + 1));
          timer.current = window.setTimeout(fail, 8000);
          return;
        }
        if (data.phase === 'failed') {
          fail();
          return;
        }
        const pass =
          data.ok &&
          data.stdout.replace(/\n$/, '') ===
            cases[i].expected.replace(/\n$/, '');
        setResults((old) => [
          ...old,
          (pass ? 'Passed' : 'Failed') +
            ' · ' +
            (data.stderr || JSON.stringify(data.stdout)),
        ]);
        if (++i < cases.length) start();
        else {
          finish();
          tell('Tests complete.');
        }
      };
      start();
    } catch {
      finish();
      tell('Unable to load the test runner.');
    }
  }
  return (
    <div className="space-y-2 bg-[#101c30] px-4 py-3 text-xs text-slate-200">
      <div className="flex flex-wrap gap-2">
        <button className={pill} onClick={expand}>
          {expanded ? 'Exit full screen' : 'Full screen'}
        </button>
        <button
          className={pill}
          onClick={() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(
              new Blob([code], { type: 'text/plain' }),
            );
            a.download = filename + '.py';
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          }}
        >
          Download .py
        </button>
        <button
          className={pill}
          onClick={() => {
            const link =
              location.origin + '/quizzes#python=' + encodeURIComponent(code);
            if (link.length > 15000) {
              tell('Program too long for a link. Download it instead.');
              return;
            }
            setUrl(link);
          }}
        >
          Share code
        </button>
      </div>
      {url && (
        <div className="space-y-2">
          <p>
            Anyone with this link can read your code. Remove private details
            before sharing. Input is excluded.
          </p>
          <input
            className={field + ' w-full'}
            readOnly
            aria-label="Program link"
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className={pill}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                tell('Link copied.');
              } catch {
                tell('Select the link above and copy it manually.');
              }
            }}
          >
            Copy link
          </button>
        </div>
      )}
      <details>
        <summary className="cursor-pointer py-2 font-bold text-sky-300">
          My programs · {files.length} saved
        </summary>
        <div className="flex gap-2">
          <input
            aria-label="Program name"
            maxLength={48}
            className={field + ' flex-1'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={pill} onClick={save}>
            Save locally
          </button>
        </div>
        <p className="my-2">
          Code and input stay in this browser. Use letters, numbers, _ or - in
          the file name.
        </p>
        {files.map((f) => (
          <button
            key={f.name}
            className={pill + ' mr-1 break-all'}
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Replace the current editor and input with ' +
                    f.name +
                    '.py?',
                )
              ) {
                setName(f.name);
                load(f.code, f.stdin);
              }
            }}
          >
            Open {f.name}.py
          </button>
        ))}
      </details>
      <details>
        <summary className="cursor-pointer py-2 font-bold text-sky-300">
          Test cases · {cases.length}
        </summary>
        <p>
          One input per line. Output must match, ignoring one final newline.
        </p>
        {cases.map((c, i) => (
          <div key={i} className="my-2 space-y-1">
            Case {i + 1}
            <div className="grid grid-cols-2 gap-2">
              {(['input', 'expected'] as const).map((k) => (
                <textarea
                  key={k}
                  className={field}
                  disabled={busy}
                  aria-label={k + ' ' + (i + 1)}
                  placeholder={k === 'input' ? 'Input' : 'Expected output'}
                  value={c[k]}
                  onChange={(e) => {
                    setResults([]);
                    setCases(
                      cases.map((v, j) =>
                        j === i ? { ...v, [k]: e.target.value } : v,
                      ),
                    );
                  }}
                />
              ))}
            </div>
            {results[i] && (
              <pre
                className={
                  'max-h-28 overflow-auto ' +
                  (results[i].startsWith('Passed')
                    ? 'text-emerald-300'
                    : 'text-rose-300')
                }
              >
                {results[i]}
              </pre>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            className={pill}
            disabled={busy || cases.length >= 5}
            onClick={() => setCases([...cases, { input: '', expected: '' }])}
          >
            Add case
          </button>
          {cases.length > 1 && (
            <button
              className={pill}
              disabled={busy}
              onClick={() => {
                setResults([]);
                setCases(cases.slice(0, -1));
              }}
            >
              Remove last
            </button>
          )}
          {testing ? (
            <button
              className={pill}
              onClick={() => {
                finish();
                tell('Tests stopped.');
              }}
            >
              Stop tests
            </button>
          ) : (
            <button
              className={pill}
              disabled={busy || !code.trim()}
              onClick={runTests}
            >
              Run tests
            </button>
          )}
        </div>
      </details>
      <div role="status" className="text-amber-200">
        {message}
      </div>
    </div>
  );
}
