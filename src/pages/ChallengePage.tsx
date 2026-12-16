import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Swords, Trophy } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthStore } from '../stores/useAuthStore';
import { safeGetLocalStorage } from '../utils/storage';
import type { AttemptResponse } from '../types/quiz';

interface ChallengeInfo {
  token: string;
  creatorName: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  questionCount: number;
  timeLimitSeconds: number;
  status: 'open' | 'completed' | 'expired';
  expiresAt: string;
}

interface ChallengeResult {
  token: string;
  status: string;
  participants: Array<{
    displayName: string;
    score: number | null;
    timeTakenSeconds: number | null;
  }>;
  winnerName: string | null;
  isDraw: boolean;
}

export function ChallengePage() {
  usePageMeta('Friend Challenge — Python Mama');
  const { token } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [info, setInfo] = useState<ChallengeInfo | null>(null);
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [guestName, setGuestName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiRequest<ChallengeInfo>(`/api/challenges/${token}`)
      .then(setInfo)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Challenge not found')
      );
    apiRequest<ChallengeResult>(`/api/challenges/${token}/result`)
      .then(setResult)
      .catch(() => {});
  }, [token]);

  const handleJoinAndStart = async () => {
    if (!token || !info) return;
    try {
      const guestSessionId = safeGetLocalStorage<string | undefined>(
        'pm_guest_session_v2',
        undefined
      );
      await apiRequest(`/api/challenges/${token}/join`, {
        method: 'POST',
        body: JSON.stringify({
          guestName: user ? undefined : guestName.trim() || 'Challenger',
          guestSessionId,
        }),
      });
      const attempt = await apiRequest<AttemptResponse>('/api/quizzes/start', {
        method: 'POST',
        body: JSON.stringify({
          category: 'friend_challenge',
          challengeToken: token,
          mode: user ? 'competitive' : 'practice',
          guestSessionId,
        }),
      });
      navigate(`/quiz/attempt/${attempt.attemptId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to join friend challenge'
      );
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-rose-400/30 bg-[#101C30] p-6 text-center">
        <p className="text-sm text-rose-200">{error}</p>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="py-12 text-center text-sm text-slate-300">
        Loading friend challenge...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <section className="rounded-3xl border border-[#A78BFA]/35 bg-[#101C30]/85 p-6 sm:p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#A78BFA]/20 text-[#A78BFA]">
          <Swords className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-white">
          {info.creatorName} Challenged You!
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {info.questionCount} Questions • {info.difficulty} difficulty •{' '}
          {Math.round(info.timeLimitSeconds / 60)} mins
        </p>

        {!user && (
          <input
            type="text"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Enter your display name"
            className="mt-4 w-full rounded-full border border-white/15 bg-[#080F20] px-4 py-2.5 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
          />
        )}

        <button
          type="button"
          onClick={handleJoinAndStart}
          className="mt-5 inline-flex items-center gap-2 rounded-full pm-btn-purple px-7 py-3 text-sm font-semibold text-white"
        >
          Accept &amp; Start Challenge
        </button>
      </section>

      {result && result.participants.length > 0 && (
        <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Trophy className="h-4 w-4 text-[#FFD343]" />
            Challenge Standings
          </h2>
          {result.participants.map((p, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#080F20] px-4 py-3 text-xs"
            >
              <span className="font-semibold text-white">{p.displayName}</span>
              <span className="text-[#FFD343]">
                {p.score !== null ? `${p.score} pts (${p.timeTakenSeconds}s)` : 'Pending'}
              </span>
            </div>
          ))}
          {result.winnerName && (
            <p className="text-center text-xs font-bold text-emerald-400">
              Winner: {result.winnerName}
            </p>
          )}
          {result.isDraw && (
            <p className="text-center text-xs font-bold text-[#38BDF8]">
              It&apos;s a Draw!
            </p>
          )}
        </section>
      )}
    </div>
  );
}
