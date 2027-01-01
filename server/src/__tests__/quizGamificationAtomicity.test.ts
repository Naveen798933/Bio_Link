import { describe, expect, it } from 'vitest';
import { getRepository } from '../repositories/index.js';
import { LEVELS, XP_CONFIG } from '../data/store.js';
import type { QuizResultSummary } from '../types/models.js';

describe('quiz gamification idempotency', () => {
  it('applies XP, badges, streak and revision deltas only once for concurrent retries', async () => {
    const repo = getRepository();
    const userId = 'quiz-idempotency-user-' + crypto.randomUUID();
    const attemptId = crypto.randomUUID();
    const result = {
      attemptId,
      userId,
      quizTitle: 'Atomicity regression test',
      category: 'topic',
      totalQuestions: 2,
      attemptedQuestions: 2,
      correctCount: 2,
      partialCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
      marksObtained: 2,
      maxMarks: 2,
      percentage: 100,
      accuracy: 100,
      timeTakenSeconds: 12,
      xpEarned: 0,
      newBadges: [],
      isVerified: true,
      submittedAt: new Date().toISOString(),
      review: [
        {
          attemptQuestionId: 'aq-1',
          questionId: 'q-1',
          topicId: 'day-01',
          conceptId: 'atomic-concept',
          isAttempted: true,
          isCorrect: true,
          isPartial: false,
          marksAwarded: 1,
          maxMarks: 1,
          explanation: 'test',
        },
        {
          attemptQuestionId: 'aq-2',
          questionId: 'q-2',
          topicId: 'day-01',
          conceptId: 'atomic-concept',
          isAttempted: true,
          isCorrect: true,
          isPartial: false,
          marksAwarded: 1,
          maxMarks: 1,
          explanation: 'test',
        },
      ],
    } as unknown as QuizResultSummary;

    const apply = () => repo.applyQuizGamificationOnce(
      userId,
      result,
      LEVELS,
      XP_CONFIG,
      'Asia/Kolkata'
    );

    const [first, concurrentRetry] = await Promise.all([apply(), apply()]);
    const laterRetry = await apply();

    expect(concurrentRetry).toEqual(first);
    expect(laterRetry).toEqual(first);
    expect(first.xpEarned).toBe(
      result.correctCount * XP_CONFIG.correctQuizAnswer +
      XP_CONFIG.completeTopicQuiz +
      XP_CONFIG.perfectQuizBonus
    );

    const transactions = await repo.getXpTransactions(userId);
    expect(transactions).toHaveLength(3);

    const revisions = await repo.getRevisionStats(userId);
    expect(revisions).toHaveLength(1);
    expect(revisions[0].correctedCount).toBe(2);
    expect(revisions[0].incorrectCount).toBe(0);

    const profile = await repo.getOrCreateProfile(userId);
    expect(profile.totalXp).toBe(first.totalXp);
    expect(profile.currentStreak).toBe(first.currentStreak);
    expect(profile.earnedBadges.map((badge) => badge.badgeId)).toContain('perfect_score');
    expect(profile.earnedBadges.map((badge) => badge.badgeId)).toContain('quiz_rookie');
  });
  it('locks an official daily pass and its rewards only once across retries and competing attempts', async () => {
    const repo = getRepository();
    const userId = 'official-idempotency-user-' + crypto.randomUUID();
    const params = {
      userId,
      attemptId: crypto.randomUUID(),
      courseId: '100-days-of-python',
      dayNumber: 1,
      officialScore: 8,
      xpAward: XP_CONFIG.completeTopicQuiz + 8 * 3,
      streakBonusXp: XP_CONFIG.sevenDayStreakBonus,
      levels: LEVELS,
      timezone: 'Asia/Kolkata',
    };

    const [first, concurrentRetry] = await Promise.all([
      repo.applyOfficialDailyOnce(params),
      repo.applyOfficialDailyOnce(params),
    ]);
    const laterRetry = await repo.applyOfficialDailyOnce(params);
    const competingAttempt = await repo.applyOfficialDailyOnce({
      ...params,
      attemptId: crypto.randomUUID(),
      officialScore: 9,
    });

    expect(concurrentRetry).toEqual(first);
    expect(laterRetry).toEqual(first);
    expect(first.lockedNow).toBe(true);
    expect(first.officialScore).toBe(8);
    expect(competingAttempt.lockedNow).toBe(false);
    expect(competingAttempt.officialScore).toBe(8);
    expect(competingAttempt.xpEarned).toBe(0);

    const completions = await repo.getOfficialCompletions(userId, params.courseId);
    expect(completions).toHaveLength(1);
    expect(await repo.getXpTransactions(userId)).toHaveLength(1);
  });

});
