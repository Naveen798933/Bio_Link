import { useEffect } from 'react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { drills, record } from '../../utils/practice';
import { useAuthStore } from '../../stores/useAuthStore';
const Editor = lazy(() =>
  import('../coding/PythonCodeEditor').then((m) => ({
    default: m.PythonCodeEditor,
  })),
);
const btn =
  'rounded-xl border border-sky-300/25 px-3 py-2 text-sm font-bold text-sky-100 hover:bg-sky-300/10';
export function LessonLab({ day, code }: { day: number; code: string }) {
  useEffect(() => {
    if (location.hash === '#practice')
      requestAnimationFrame(() =>
        document.getElementById('practice')?.scrollIntoView(),
      );
  }, []);
  const [mode, setMode] = useState<'predict' | 'bug'>('predict');
  const [choice, choose] = useState<number | null>(null);
  const [hint, showHint] = useState(false);
  const [open, toggle] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const exercise = drills[day]?.[mode];
  if (!exercise) return null;
  const reset = () => {
    choose(null);
    showHint(false);
  };
  return (
    <section
      id="practice"
      className="scroll-mt-24 min-w-0 space-y-4 rounded-3xl border border-teal-400/25 bg-[#0c192e] p-4 text-slate-100 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">
          Day {String(day).padStart(2, '0')} · Practice lab
        </h2>
        <Link className="text-xs font-bold text-teal-300" to="/dashboard">
          My progress →
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {(['predict', 'bug'] as const).map((k) => (
          <button
            key={k}
            aria-pressed={k === mode}
            className={btn + ' aria-pressed:bg-sky-500/25'}
            onClick={() => {
              setMode(k);
              reset();
            }}
          >
            {k === 'predict' ? 'Predict the Output' : 'Find the Bug'}
          </button>
        ))}
      </div>
      <pre className="overflow-auto rounded-xl bg-[#050c19] p-4 text-sm text-yellow-200">
        {exercise.code}
      </pre>
      <p className="text-sm">
        {mode === 'predict'
          ? 'What will Python display?'
          : exercise.hint + ' Which fix works?'}
      </p>
      <div className="grid gap-2">
        {exercise.choices.map((x, i) => (
          <button
            key={i}
            disabled={choice !== null}
            onClick={() => {
              choose(i);
              record(useAuthStore.getState().user?.id, {
                id: day + '-' + mode,
                correct: i === exercise.answer,
              });
            }}
            className={
              btn +
              ' text-left ' +
              (choice === i
                ? choice === exercise.answer
                  ? 'bg-emerald-800'
                  : 'bg-rose-900'
                : '')
            }
          >
            {String.fromCharCode(65 + i)} · {x}
          </button>
        ))}
      </div>
      {mode === 'predict' && choice === null && (
        <button className="text-sm text-sky-200" onClick={() => showHint(true)}>
          {hint ? exercise.hint : 'Show hint'}
        </button>
      )}
      {choice !== null && (
        <div role="status" className="space-y-2 text-sm">
          <strong>
            {choice === exercise.answer
              ? 'Correct!'
              : 'Check again. ' + exercise.choices[exercise.answer]}
          </strong>
          <p>{exercise.why}</p>
          <button className={btn} onClick={reset}>
            Try again
          </button>
        </div>
      )}
      <p className="text-xs text-slate-400">
        Practice only · Signed in? Your first synced answer counts each day.
        Guest progress stays in this browser. Official scores stay unchanged.
      </p>
      <button
        className="rounded-full pm-btn-yellow px-5 py-3 text-sm font-bold"
        aria-expanded={open}
        onClick={() => {
          setLoaded(true);
          toggle(!open);
        }}
      >
        {open ? 'Hide editor' : 'Edit & run lesson example'}
      </button>
      {loaded && (
        <div hidden={!open}>
          <Suspense fallback={<p>Loading editor…</p>}>
            <Editor
              initialCode={code}
              initialStdin={day === 7 ? 'Maya' : ''}
              playground
            />
          </Suspense>
        </div>
      )}
    </section>
  );
}
