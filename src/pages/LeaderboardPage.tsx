import { useEffect, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { usePageMeta } from '../hooks/usePageMeta';
import { CylindricalCard } from '../components/cards/CylindricalCard';

const BOARD_TABS = [
  { id: 'official', label: '100-Day Official Points' },
  { id: 'daily', label: 'Daily Challenge' },
  { id: 'weekly', label: 'Weekly XP' },
  { id: 'monthly', label: 'Monthly XP' },
  { id: 'all-time', label: 'All-Time XP' },
  { id: 'coding', label: 'Coding' },
  { id: 'mock', label: 'Mock Test' },
];

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  level?: number;
  levelTitle?: string;
  score?: number;
  badgesCount?: number;
  totalOfficialPoints?: number;
  completedDays?: number;
  badgeTier?: string | null;
  isCurrentUser: boolean;
}

export function LeaderboardPage() {
  usePageMeta('Leaderboard — Python Mama');
  const [board, setBoard] = useState('official');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isBackendApiConfigured()) return;
    setLoading(true);
    const endpoint =
      board === 'official'
        ? '/api/v3/leaderboard/official'
        : `/api/leaderboard/${board}`;
    apiRequest<{ entries: LeaderboardEntry[] }>(endpoint)
      .then((res) => setEntries(res.entries))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [board]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 sm:p-8 backdrop-blur-xl">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD343]/35 bg-[#FFD343]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFD343]">
          <Trophy className="h-3.5 w-3.5" />
          Verified Competition
        </span>
        <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-white">
          Python Mama Leaderboards
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-300">
          Opt-in server-verified scores and XP rankings. No fabricated
          participants.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {BOARD_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBoard(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                board === t.id
                  ? 'pm-btn-purple text-white'
                  : 'border border-white/10 bg-[#080F20]/80 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-300">
          Loading rankings...
        </div>
      ) : entries.length > 0 ? (
        <div className="space-y-3">
          {entries.map((entry) => (
            <CylindricalCard
              key={`${entry.rank}-${entry.displayName}`}
              accent={
                entry.rank === 1
                  ? 'yellow'
                  : entry.rank <= 3
                    ? 'purple'
                    : 'blue'
              }
              compact
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full font-display text-sm font-bold ${
                      entry.rank === 1
                        ? 'bg-[#FFD343] text-[#080F20]'
                        : entry.rank === 2
                          ? 'bg-slate-200 text-[#080F20]'
                          : entry.rank === 3
                            ? 'bg-amber-600 text-white'
                            : 'border border-white/15 bg-white/5 text-slate-200'
                    }`}
                  >
                    {entry.rank === 1 ? <Crown className="h-4 w-4" /> : entry.rank}
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-white">
                      {entry.displayName}{' '}
                      {entry.isCurrentUser && (
                        <span className="text-xs text-[#38BDF8]">(You)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {board === 'official'
                        ? `${entry.completedDays ?? 0} Official Days${entry.badgeTier ? ` • ${entry.badgeTier.toUpperCase()} Tier` : ''}`
                        : `Level ${entry.level ?? 1} • ${entry.levelTitle ?? 'Learner'}`}
                    </p>
                  </div>
                </div>
                <span className="font-display text-sm sm:text-base font-bold text-[#FFD343]">
                  {board === 'official'
                    ? `${entry.totalOfficialPoints ?? 0} / 1000`
                    : `${entry.score ?? 0} XP`}
                </span>
              </div>
            </CylindricalCard>
          ))}
        </div>
      ) : (
        <CylindricalCard accent="blue" className="py-8 text-center">
          <p className="text-sm text-slate-200">
            No verified rankings recorded for this period yet.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {isBackendApiConfigured()
              ? 'Be the first opted-in student to complete a verified challenge!'
              : 'Connect the Python Mama Backend API (VITE_API_BASE_URL) to enable live verified leaderboards.'}
          </p>
        </CylindricalCard>
      )}
    </div>
  );
}
