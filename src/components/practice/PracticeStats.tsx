import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  activity,
  daysBack,
  watchPractice,
  type Activity,
} from '../../utils/practice';
import { getAllNotes } from '../../services/contentService';
export function PracticeStats({ user }: { user?: string }) {
  const [cloud, setCloud] = useState<{ user: string; data: Activity | null }>();
  useEffect(
    () =>
      user
        ? watchPractice(user, (data) => setCloud({ user, data }))
        : undefined,
    [user],
  );
  const synced = user && cloud?.user === user ? cloud.data : undefined;
  const data = synced ?? activity(user);
  const entries = Object.values(data);
  const runs = entries.reduce((n, d) => n + d.runs, 0);
  const answers = entries.flatMap((d) => Object.entries(d.answers));
  const topics = getAllNotes()
    .flatMap((note) => {
      const list = answers.filter(([id]) => id.startsWith(note.day + '-'));
      return list.length
        ? [
            {
              ...note,
              total: list.length,
              correct: list.filter(([, ok]) => ok).length,
            },
          ]
        : [];
    })
    .sort((a, b) => a.correct / a.total - b.correct / b.total);
  const next = topics.find((t) => t.correct < t.total);
  return (
    <section className="space-y-4 rounded-3xl border border-sky-300/20 bg-[#0c192e] p-5 text-slate-100">
      <h2 className="font-display text-lg font-bold">
        Practice activity · Last 28 days
      </h2>
      <div className="grid grid-cols-3 gap-2 text-xs text-slate-300">
        {[
          [entries.length, 'Active days'],
          [runs, 'Successful runs'],
          [
            answers.length
              ? Math.round(
                  (100 * answers.filter(([, ok]) => ok).length) /
                    answers.length,
                ) + '%'
              : '—',
            'First try accuracy',
          ],
        ].map(([n, label]) => (
          <div className="rounded-xl bg-white/5 p-3" key={label}>
            <strong className="block text-xl text-teal-200">{n}</strong>
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs sm:grid-cols-14">
        {daysBack().map((date) => {
          const day = data[date],
            count = day ? day.runs + Object.keys(day.answers).length : 0;
          const label = date + ' · ' + count + ' activities';
          return (
            <span
              className={
                'rounded-md py-2 ' +
                (count > 2
                  ? 'bg-emerald-300 text-slate-950'
                  : count
                    ? 'bg-teal-800 text-white'
                    : 'bg-slate-800 text-slate-400')
              }
              key={date}
              title={label}
              aria-label={label}
            >
              {date.slice(-2)}
            </span>
          );
        })}
      </div>
      <p className="text-xs text-slate-400">
        Oldest to newest · Gray 0 · Teal 1–2 · Mint 3+ activities.{' '}
        {!user
          ? 'This browser only.'
          : synced
            ? 'Account synced.'
            : synced === null
              ? 'Sync unavailable. Showing this browser.'
              : 'Syncing…'}{' '}
        Counts successful playground runs and the first answer per challenge
        each day.
      </p>
      {topics.map((t) => (
        <Link
          key={t.day}
          to={'/notes/day/' + t.day + '#practice'}
          className="flex justify-between gap-2 text-sm"
        >
          <span>{t.title}</span>
          <b>
            {t.correct}/{t.total} · {Math.round((100 * t.correct) / t.total)}%
          </b>
        </Link>
      ))}
      <Link
        className="inline-block text-sm font-bold text-yellow-300"
        to={next ? '/notes/day/' + next.day + '#practice' : '/notes'}
      >
        {next ? 'Revise ' + next.title : 'Choose a lesson to practice'} →
      </Link>
    </section>
  );
}
