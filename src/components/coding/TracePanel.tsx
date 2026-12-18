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
  const [speed, setSpeed] = useState(1);
  const [stops, setStops] = useState<number[]>([]);
  const [watch, setWatch] = useState('');
  const { steps, truncated } = trace;
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (index >= last) play(false);
      else {
        const next = index + 1;
        setIndex(next);
        if (next === last || stops.includes(steps[next].line)) play(false);
      }
    }, 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed, steps, stops]);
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
  const names = Array.from(new Set(steps.filter(s => s.scope === step.scope).flatMap(s => s.values.map(([n]) => n))));
  const variable = names.includes(watch) ? watch : names[0];
  const history = steps.flatMap((s, i) => {
    if (!variable || s.scope !== step.scope) return [];
    const value = s.values.find(([n]) => n === variable)?.[1];
    const before = steps[i-1];
    if (value === undefined || (before?.scope === s.scope && before.values.some(([n,v]) => n === variable && v === value))) return [];
    return [{value, i}];
  });
  const count = steps.filter(s => s.line === step.line).length;
  const visit = steps.slice(0,index+1).filter(s => s.line === step.line).length;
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
      <div className="flex flex-wrap items-center gap-2 text-slate-300">
        <span>Scope · {step.scope}</span>
        <span>Visit {visit} / {count}</span>
        <label className="ml-auto">Speed <select aria-label="Playback speed" className="rounded-lg bg-slate-900 px-2 py-2 text-white" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
          {[0.25,0.5,1,1.5,2,4].map(n=><option key={n} value={n}>{n}×</option>)}
        </select></label>
      </div>
      <div className="overflow-auto rounded-xl bg-black/40 py-2 font-mono text-sm">
        {lines.slice(Math.max(0,step.line-4),step.line+3).map((line,i)=>{
          const n = Math.max(0,step.line-4)+i+1;
          const active = n === step.line;
          const target = steps.findIndex((s,j)=>s.line===n && j>index);
          const first = steps.findIndex(s=>s.line===n);
          return <div key={n} className={'flex w-max min-w-full items-center '+(active?'bg-yellow-300/15 text-yellow-100':'text-slate-400')}>
            <button type="button" disabled={first<0} aria-label={'Breakpoint line '+n} aria-pressed={stops.includes(n)}
              className="min-w-16 px-2 py-2 text-left disabled:opacity-30"
              onClick={()=>setStops(old=>old.includes(n)?old.filter(x=>x!==n):[...old,n])}>
              <span className="text-rose-400">{stops.includes(n)?'●':'○'}</span> {n}
            </button>
            <button type="button" disabled={first<0} className="flex-1 whitespace-pre pr-3 text-left" onClick={()=>go(target<0?first:target)}>{line || ' '}</button>
          </div>;
        })}
      </div>
      <p className="text-slate-400">{english?'Tap a line number to pause replay after that step. Tap code to jump.':'Line number nokkithe replay aa step tarvatha aaguthundhi. Code nokkithe aa line ki velthav.'}</p>
      {stops.length>0 && <button type="button" className={pill} onClick={()=>setStops([])}>Clear breakpoints ({stops.join(', ')})</button>}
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
            {name} = {prev?.scope===step.scope && changes.some(([k])=>k===name) && prev.values.some(([k])=>k===name) &&
              <span className="text-slate-400">{prev.values.find(([k])=>k===name)?.[1]} → </span>}{v}
          </div>
        ))}
      </div>
      {variable && <div className="rounded-xl border border-white/10 p-3">
        <label>Variable history <select aria-label="Watch variable" className="ml-2 max-w-full rounded bg-slate-900 p-2" value={variable} onChange={e=>setWatch(e.target.value)}>
          {names.map(n=><option key={n}>{n}</option>)}
        </select></label>
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {history.map(h=><button key={h.i} type="button" className={pill+' shrink-0 max-w-48 truncate '+(h.i===index?'ring-1 ring-teal-300':h.i>index?'opacity-60':'')} onClick={()=>go(h.i)}>
            Step {h.i+1} · {h.value}
          </button>)}
        </div>
      </div>}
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
