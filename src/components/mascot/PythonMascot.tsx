import { useAuthStore } from '../../stores/useAuthStore';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export type MascotState =
  | 'welcome'
  | 'idle'
  | 'learning'
  | 'thinking'
  | 'correct'
  | 'incorrect'
  | 'coding'
  | 'quiz_complete'
  | 'level_up'
  | 'badge_unlocked'
  | 'streak_milestone'
  | 'official_pass'
  | 'official_fail'
  | 'grand_test_ready'
  | 'certificate_earned';

const MASCOT_DIALOGUES: Record<MascotState, string> = {
  welcome: 'Welcome Mama! Ready to learn Python?',
  idle: 'Code a little every day to build momentum!',
  learning: 'Step by step — focus on the core concept.',
  thinking: 'Take your time and trace the logic carefully.',
  correct: 'Great job! Keep coding.',
  incorrect: "No problem, Mama! Let's revise this concept.",
  coding: 'Clean indentation and test edge cases!',
  quiz_complete: 'Well done completing the challenge!',
  level_up: 'Congratulations! You unlocked a new level.',
  badge_unlocked: 'Awesome! A new achievement badge is yours!',
  streak_milestone: 'Consistency wins! Keep that streak glowing!',
  official_pass: 'Day score locked cleanly! Onward to the next lesson!',
  official_fail: 'Review the handwritten notes & retry — you got this!',
  grand_test_ready: 'All 100 days complete! Ready for the Grand Test!',
  certificate_earned: 'Verified Python Mama graduate! Proud of you!',
};

interface PythonMascotProps {
  state?: MascotState;
  dialogue?: string;
  compact?: boolean;
  silent?: boolean;
}

export function PythonMascot({
  state = 'idle',
  dialogue,
  compact = false,
  silent = false,
}: PythonMascotProps) {
  const { mascotEnabled } = useAuthStore();
  const reducedMotion = useReducedMotion();

  if (!mascotEnabled) return null;

  const isCelebrating =
    state === 'correct' ||
    state === 'quiz_complete' ||
    state === 'level_up' ||
    state === 'badge_unlocked' ||
    state === 'streak_milestone' ||
    state === 'official_pass' ||
    state === 'certificate_earned';

  const isEncouraging = state === 'incorrect' || state === 'official_fail';
  const showBubble = !silent && state !== 'thinking';
  const message = dialogue || MASCOT_DIALOGUES[state];

  const animateClass =
    !reducedMotion && state !== 'coding' ? 'animate-pm-float' : '';

  return (
    <div className="inline-flex items-center gap-3">
      <div
        className={`relative flex shrink-0 items-center justify-center rounded-full border p-1.5 backdrop-blur-md transition ${
          isCelebrating
            ? 'border-[#FFD343]/60 bg-[#FFD343]/15 shadow-[0_0_24px_rgba(255,211,67,0.3)]'
            : isEncouraging
              ? 'border-[#38BDF8]/50 bg-[#3776AB]/20'
              : 'border-white/15 bg-[#101C30]/85'
        } ${compact ? 'h-12 w-12' : 'h-16 w-16'} ${animateClass}`}
        aria-hidden="true"
      >
        {/* Original lightweight SVG Python-inspired companion mascot */}
        <svg viewBox="0 0 64 64" className="h-full w-full" fill="none">
          <circle cx="32" cy="34" r="22" fill="#080F20" />
          {/* Snake hood / head */}
          <path
            d="M16 38c0-11 7-20 16-20s16 9 16 20c0 6-5 11-16 11s-16-5-16-11z"
            fill="#3776AB"
          />
          <path
            d="M21 39c0-7 5-12 11-12s11 5 11 12c0 4-4 8-11 8s-11-4-11-8z"
            fill="#FFD343"
          />
          {/* Sunglasses / Eyes */}
          <rect x="20" y="25" width="10" height="6" rx="2.5" fill="#080F20" />
          <rect x="34" y="25" width="10" height="6" rx="2.5" fill="#080F20" />
          <line x1="30" y1="28" x2="34" y2="28" stroke="#080F20" strokeWidth="2" />
          <circle cx="24" cy="28" r="1.3" fill="#38BDF8" />
          <circle cx="38" cy="28" r="1.3" fill="#38BDF8" />
          {/* Smile */}
          <path
            d={isEncouraging ? 'M27 39c3-1 7-1 10 0' : 'M26 37c3 4 9 4 12 0'}
            stroke="#080F20"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Crown on level up / celebration */}
          {isCelebrating && (
            <path
              d="M23 14l4-5 5 4 5-4 4 5z"
              fill="#FFD343"
              stroke="#080F20"
              strokeWidth="1.2"
            />
          )}
        </svg>
      </div>

      {showBubble && (
        <div className="max-w-xs rounded-2xl border border-white/10 bg-[#101C30]/90 px-3.5 py-2 text-xs text-slate-200 shadow-lg">
          {message}
        </div>
      )}
    </div>
  );
}
