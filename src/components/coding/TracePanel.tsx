import { useEffect, useState } from 'react';
export type Step = {
  line: number;
  scope: string;
  values: [string, string][];
  output: string;
  error: string;
};
export type Replay = { steps: Step[]; truncated: boolean };
export const pill =
  'rounded-xl border border-sky-300/25 bg-sky-300/10 px-3 py-2 text-xs font-bold text-sky-100 hover:bg-sky-300/20 disabled:opacity-40';
export function TracePanel({ trace, code }: { trace: Replay; code: string }) {
  const [index, setIndex] = useState(0);
  const [playing, play] = useState(false);
  const [english, setEnglish] = useState(false);
  const { steps, truncated } = trace;
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (index >= last) play(false);
      else setIndex(index + 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [playing, index, last]);
  if (!steps.length)
    return (
      <p className="p-4 text-sm text-amber-200">
        No executable steps. Check your code and the error console.
      </p>
    );
  const step = steps[index],
    lines = code.split('\n');
  const source = lines[step.line - 1] ?? '';
  const prev = steps[index - 1];
  const changes = step.values.filter(
    ([name, v]) =>
      prev?.scope !== step.scope ||
      !prev.values.some(([n, x]) => n === name && v === x),
  );
  const summary = changes.map(([k, v]) => k + ' = ' + v).join(', ');
  const wrote = step.output !== (prev?.output ?? '');
  const assignment = /^\s*([a-zA-Z_]\w*)\s*=(?!=)\s*([^;#]+)$/.exec(source);
  const value = step.values.find(([name]) => name === assignment?.[1])?.[1];
  const rhs = assignment?.[2].trim();
  const explanation = step.error
    ? step.error +
      (english ? ' occurred on this line.' : ' ee line lo vachindi.')
    : assignment && value
      ? english
        ? `Python evaluates ${rhs} and assigns ${value} to ${assignment[1]}.`
        : `Mundu ${rhs} ni evaluate chestundi. Vachina value ${value} ni ${assignment[1]} ki assign chestundi.`
      : summary
        ? (english
            ? 'Current values after this line: '
            : 'Ee line tarvatha values: ') + summary
        : wrote
          ? (english
              ? 'This line added to the output: '
              : 'Ee line output ki add chesindi: ') +
            JSON.stringify(
              step.output.slice(
                prev?.output.length ?? 0,
                (prev?.output.length ?? 0) + 120,
              ),
            )
          : /^\s*(if|elif|while)\b/.test(source)
            ? english
              ? 'The condition decides which line runs next.'
              : 'Ee condition batti next ye line run avuthundo telustundi.'
            : /^\s*for\b/.test(source)
              ? english
                ? 'The loop checks for the next item.'
                : 'Loop next item kosam check chestundi.'
              : english
                ? 'This step left the displayed values unchanged.'
                : 'Ee step lo chupinchina values maaraledu.';
  function go(n: number) {
    play(false);
    setIndex(n);
  }
  return (
    <section
      aria-label="Code visualizer"
      className="space-y-3 border-t border-sky-300/20 bg-[#101c34] p-4 text-xs text-slate-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm text-yellow-300">
          Step {index + 1} / {steps.length} · Line {step.line}
        </b>
        <button className={pill} onClick={() => setEnglish(!english)}>
          {english ? 'Tenglish' : 'English'}
        </button>
      </div>
      <pre className="overflow-auto rounded-lg border-l-4 border-yellow-300 bg-black/40 p-3 text-sm text-yellow-100">
        {source}
      </pre>
      <div className="flex items-start gap-2">
        <img
          alt=""
          src="/logo/python-mama-logo.jpg"
          className="h-8 w-8 rounded-full"
        />
        <p aria-live="polite" className="break-all leading-5">
          {explanation}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {step.values.map(([name, v]) => (
          <div
            key={name}
            className={
              'max-w-full rounded-lg border p-2 font-mono break-all ' +
              (changes.some(([k]) => k === name)
                ? 'border-teal-300/50 text-teal-200'
                : 'border-white/10')
            }
          >
            {name} = {v}
          </div>
        ))}
      </div>
      <div>Output so far</div>
      <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-emerald-300">
        {step.output || '—'}
      </pre>
      <input
        className="w-full accent-yellow-300"
        aria-label="Execution step"
        type="range"
        min={0}
        max={last}
        value={index}
        onChange={(e) => go(+e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <button className={pill} onClick={() => go(0)}>
          Restart
        </button>
        <button
          className={pill}
          disabled={!index}
          onClick={() => go(index - 1)}
        >
          Back
        </button>
        <button
          className={pill}
          onClick={() => {
            if (index === last) setIndex(0);
            play(!playing);
          }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          className={pill}
          disabled={index === last}
          onClick={() => go(index + 1)}
        >
          Next
        </button>
      </div>
      <details>
        <summary className="cursor-pointer py-2 font-bold text-sky-300">
          Dry run table
        </summary>
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                {['Step', 'Line', 'Scope', 'Variables', 'Output'].map((h) => (
                  <th key={h} className="p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {steps.map((s, n) => (
                <tr
                  key={n}
                  className={
                    index === n
                      ? 'bg-yellow-300/15'
                      : 'border-t border-white/10'
                  }
                >
                  <td>
                    <button className={pill} onClick={() => go(n)}>
                      {n + 1}
                    </button>
                  </td>
                  <td>{s.line}</td>
                  <td>{s.scope}</td>
                  <td className="min-w-32 break-all p-2 font-mono">
                    {s.values.map((pair) => pair.join(' = ')).join(', ') || '—'}
                  </td>
                  <td className="min-w-20 whitespace-pre-wrap break-all">
                    {s.output || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="text-slate-400">
        {truncated ? 'Showing the first 200 steps. ' : ''}Preview shows up to 12
        local names per step, shortened values and 1,600 output characters.
      </p>
    </section>
  );
}
