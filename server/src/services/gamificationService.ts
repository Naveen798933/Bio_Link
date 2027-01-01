import { LEVELS, XP_CONFIG, type DailyChallengeRecord } from '../data/store.js';
import { serverEnv } from '../config/env.js';
import { getRepository } from '../repositories/index.js';
import { selectRandomizedQuestions } from './randomizationEngine.js';
import type { QuizResultSummary, StudentProfile } from '../types/models.js';

export function getIstDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: serverEnv.platformTimezone || 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getPreviousIstDateString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

export function getSecondsUntilNextIstMidnight(now = new Date()): number {
  const istDate = getIstDateString(now);
  const [y, m, d] = istDate.split('-').map(Number);
  const nextMidnightUtcMs = Date.UTC(y, m - 1, d + 1, 0, 0, 0) - 330 * 60 * 1000;
  return Math.max(1, Math.floor((nextMidnightUtcMs - now.getTime()) / 1000));
}

export function resolveLevel(totalXp: number): { level: number; title: string } {
  let current = LEVELS[0];
  for (const lvl of LEVELS) {
    if (totalXp >= lvl.minXp) current = lvl;
  }
  return { level: current.level, title: current.title };
}

export async function recordQualifyingActivityAndStreak(
  userId: string,
  activityType: string,
  now = new Date()
): Promise<{ currentStreak: number; longestStreak: number; bonusAwarded: number }> {
  const repo = getRepository();
  const profile = await repo.getOrCreateProfile(userId);
  const todayIst = getIstDateString(now);
  const yesterdayIst = getPreviousIstDateString(todayIst);

  if (profile.lastActiveDate === todayIst) {
    return {
      currentStreak: profile.currentStreak,
      longestStreak: profile.longestStreak,
      bonusAwarded: 0,
    };
  }

  const nextStreak =
    profile.lastActiveDate === yesterdayIst ? profile.currentStreak + 1 : 1;
  const nextLongest = Math.max(profile.longestStreak, nextStreak);

  await repo.updateStreak(
    userId,
    nextStreak,
    nextLongest,
    todayIst,
    todayIst,
    activityType
  );

  let bonusAwarded = 0;
  if (nextStreak > 0 && nextStreak % 7 === 0) {
    const res = await repo.awardXpIdempotent(
      userId,
      'streak_bonus_7d',
      XP_CONFIG.sevenDayStreakBonus,
      `streak:${userId}:${todayIst}:${nextStreak}`
    );
    bonusAwarded = res.awarded;
  }

  return {
    currentStreak: nextStreak,
    longestStreak: nextLongest,
    bonusAwarded,
  };
}

export async function applyQuizGamification(
  userId: string,
  result: QuizResultSummary
): Promise<{ xpEarned: number; newBadges: string[]; profile: StudentProfile }> {
  const repo = getRepository();
  // The database RPC commits XP, streak, revision deltas and badge grants together.
  // Its attempt-keyed event row makes concurrent submits and post-crash retries safe.
  const applied = await repo.applyQuizGamificationOnce(
    userId,
    result,
    LEVELS,
    XP_CONFIG,
    serverEnv.platformTimezone || 'Asia/Kolkata'
  );

  const profile = await repo.getOrCreateProfile(userId);
  profile.currentLevel = applied.currentLevel;
  profile.levelTitle = resolveLevel(applied.totalXp).title;
  profile.totalXp = applied.totalXp;
  profile.currentStreak = applied.currentStreak;

  return {
    xpEarned: applied.xpEarned,
    newBadges: applied.newBadges,
    profile,
  };
}

export async function getOrCreateTodayDailyChallenge(): Promise<DailyChallengeRecord> {
  const repo = getRepository();
  const todayIst = getIstDateString();
  const existing = await repo.getDailyChallenge(todayIst);
  if (existing) return existing;

  const selected = await selectRandomizedQuestions({
    category: 'daily',
    count: 10,
  });

  const record: DailyChallengeRecord = {
    dateIst: todayIst,
    blueprintVersion: 1,
    questionIds: selected.map((q) => q.questionId),
    xpReward: XP_CONFIG.completeDailyChallenge,
    timeLimitSeconds: 600,
    participantAttemptIds: [],
  };

  return repo.createDailyChallenge(record);
}

export async function computeSmartRevision(userId: string) {
  const repo = getRepository();
  const [profile, stats, publishedDays] = await Promise.all([
    repo.getOrCreateProfile(userId),
    repo.getRevisionStats(userId),
    repo.getPublishedNoteDays(),
  ]);

  if (stats.length === 0) {
    return {
      summary:
        'Start with Day 01–04 foundations and take your first topic quiz to unlock personalized weak-topic diagnostics.',
      weakTopics: [] as Array<{
        topicId: string;
        conceptId: string;
        incorrectCount: number;
      }>,
      improvedTopics: [] as string[],
      recommendedNotes: [1, 2, 3],
      recommendedQuizDays: [1, 3],
    };
  }

  const weakEntries = stats
    .filter((r) => !r.mastered && r.incorrectCount > 0)
    .sort((a, b) => b.incorrectCount - a.incorrectCount);

  const improvedEntries = stats
    .filter((r) => r.mastered && r.incorrectCount > 0)
    .map((r) => r.topicId);

  const weakTopicIds = Array.from(new Set(weakEntries.map((w) => w.topicId)));
  const publishedSet = new Set(publishedDays);
  const recommendedNotes = weakTopicIds
    .map((id) => Number(id.replace('day-', '')))
    .filter((d) => Number.isInteger(d) && publishedSet.has(d));

  const nextUnfinishedDay = publishedDays.find(
    (d) => !profile.completedNoteDays.includes(d)
  );

  return {
    summary:
      weakTopicIds.length > 0
        ? `Focus on ${weakTopicIds.join(', ')} based on your recent quiz accuracy.`
        : 'Strong accuracy across recent topics! Keep practicing mixed challenges.',
    weakTopics: weakEntries.slice(0, 5).map((w) => ({
      topicId: w.topicId,
      conceptId: w.conceptId,
      incorrectCount: w.incorrectCount,
    })),
    improvedTopics: Array.from(new Set(improvedEntries)),
    recommendedNotes:
      recommendedNotes.length > 0
        ? recommendedNotes
        : nextUnfinishedDay
          ? [nextUnfinishedDay]
          : [1],
    recommendedQuizDays: recommendedNotes.length > 0 ? recommendedNotes : [1, 4],
  };
}
