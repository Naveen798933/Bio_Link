import crypto from 'node:crypto';
import { Router } from 'express';
import { XP_CONFIG } from '../data/store.js';
import { getRepository } from '../repositories/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { adaptiveTurnstileGuard } from '../middleware/rateLimit.js';
import {
  isLessonQuestion,
  sanitizeAttemptQuestionFromMap,
  selectRandomizedQuestionsWithPool,
} from '../services/randomizationEngine.js';
import { gradeQuizAttempt } from '../services/gradingService.js';
import { getOrSetPublicCache } from '../services/publicCache.js';
import {
  applyQuizGamification,
  getOrCreateTodayDailyChallenge,
} from '../services/gamificationService.js';
import {
  applyOfficialDailyScoreOutcome,
  assertCanStartOfficialDailyQuiz,
} from '../services/officialCourseService.js';
import {
  saveAnswerSchema,
  startQuizSchema,
  submitQuizSchema,
} from '../validators/schemas.js';
import type { QuizAttemptRecord } from '../types/models.js';

export const quizRouter = Router();

function assertAttemptOwnership(
  attempt: QuizAttemptRecord,
  userId?: string,
  guestSessionId?: string
): void {
  if (attempt.userId) {
    if (!userId || attempt.userId !== userId) {
      throw new HttpError(403, 'You do not own this quiz attempt');
    }
    return;
  }
  if (attempt.guestSessionId && guestSessionId !== attempt.guestSessionId) {
    throw new HttpError(403, 'Invalid guest session for this attempt');
  }
}

quizRouter.get('/', async (_req, res, next) => {
  try {
    const repo = getRepository();
    // Only aggregate, unpersonalized counts are cached. Question text, answer keys,
    // attempts and grading state never enter the public cache.
    const catalog = await getOrSetPublicCache('notes:quiz-catalog', 30_000, async () => {
      const [publishedDays, allPublished] = await Promise.all([
        repo.getPublishedNoteDays(),
        repo.getQuestions({ publishedOnly: true }),
      ]);
      const daySet = new Set(publishedDays);
      const counts = new Map<number, number>();
      let totalPublishedQuestions = 0;
      for (const q of allPublished) {
        if (!daySet.has(q.dayNumber) || !isLessonQuestion(q)) continue;
        counts.set(q.dayNumber, (counts.get(q.dayNumber) ?? 0) + 1);
        totalPublishedQuestions += 1;
      }
      return {
        publishedDays: publishedDays.map(day => ({ day, questionCount: counts.get(day) ?? 0 })),
        totalPublishedQuestions,
      };
    });

    res.json({
      ...catalog,
      categories: [
        { id: 'topic', title: 'Day-wise Topic Quiz', defaultCount: 10 },
        {
          id: 'daily',
          title: 'Daily Python Challenge',
          defaultCount: 10,
          xpReward: XP_CONFIG.completeDailyChallenge,
        },
        { id: 'mixed', title: 'Mixed Python Challenge', defaultCount: 15 },
        { id: 'coding', title: 'Coding Challenges', defaultCount: 5 },
        { id: 'beginner', title: 'Beginner Quiz', defaultCount: 10 },
        { id: 'intermediate', title: 'Intermediate Quiz', defaultCount: 10 },
        { id: 'advanced', title: 'Advanced Quiz', defaultCount: 10 },
        {
          id: 'mock_quick',
          title: 'Quick Mock Test (25 Qs)',
          defaultCount: 25,
          timeLimitSeconds: 1800,
        },
        {
          id: 'mock_full',
          title: 'Full Mock Test (50 Qs)',
          defaultCount: 50,
          timeLimitSeconds: 3600,
        },
      ],
    });
  } catch (err) {
    next(err);
  }
});

quizRouter.post('/start', adaptiveTurnstileGuard, async (req, res, next) => {
  try {
    const repo = getRepository();
    const body = startQuizSchema.parse(req.body);
    if (body.category === 'topic' && !body.dayNumber) throw new HttpError(400, 'Select a lesson day.');
    if (body.category === 'friend_challenge' && !body.challengeToken) throw new HttpError(400, 'Missing challenge link.');
    if (body.category === 'retry_mistakes' && !body.mistakeQuestionIds?.length) throw new HttpError(400, 'No mistakes selected.');
    const userId = req.authUser?.id ?? null;

    const publishedDays = await repo.getPublishedNoteDays();
    if (
      body.category === 'topic' &&
      body.dayNumber &&
      !publishedDays.includes(body.dayNumber)
    ) {
      throw new HttpError(
        400,
        `Day ${body.dayNumber} is not yet published for quizzes.`
      );
    }

    const explicitOfficialRequested = req.body?.mode === 'official';
    const effectiveMode = body.category === 'retry_mistakes' ? 'practice' : userId
      ? body.mode
      : explicitOfficialRequested
        ? 'official'
        : 'practice';

    if (
      effectiveMode === 'official' &&
      body.category === 'topic' &&
      body.dayNumber
    ) {
      if (!userId) {
        throw new HttpError(401, 'Please sign in to attempt Official Daily Quizzes.');
      }
      await assertCanStartOfficialDailyQuiz(userId, body.dayNumber);
    }

    const defaultCount =
      body.category === 'mixed'
        ? 15
        : body.category === 'mock_quick'
          ? 25
          : body.category === 'mock_full'
            ? 50
            : body.category === 'coding' || body.category === 'mock_coding'
              ? 5
              : 10;

    const requestedCount =
      effectiveMode === 'official' && body.category === 'topic'
        ? 10
        : (body.questionCount ?? defaultCount);

    let fixedQuestionIds: string[] | undefined;
    let timeLimitSeconds: number | null = null;
    let title = 'Python Quiz';

    if (body.category === 'daily') {
      const daily = await getOrCreateTodayDailyChallenge();
      fixedQuestionIds = daily.questionIds;
      timeLimitSeconds = daily.timeLimitSeconds;
      title = `Daily Python Challenge (${daily.dateIst})`;
    } else if (body.category === 'friend_challenge' && body.challengeToken) {
      const challenge = await repo.getFriendChallenge(body.challengeToken);
      if (!challenge) throw new HttpError(404, 'Friend challenge not found');
      if (new Date(challenge.expiresAt).getTime() < Date.now()) {
        throw new HttpError(410, 'Friend challenge has expired');
      }
      fixedQuestionIds = challenge.questionIds;
      timeLimitSeconds = challenge.timeLimitSeconds;
      title = `Friend Challenge (${challenge.difficulty})`;
    } else if (body.category === 'topic' && body.dayNumber) {
      title = `Day ${String(body.dayNumber).padStart(2, '0')} Topic Quiz`;
    } else if (body.category === 'mock_quick') {
      timeLimitSeconds = 1800;
      title = 'Quick Mock Python Test';
    } else if (body.category === 'mock_full') {
      timeLimitSeconds = 3600;
      title = 'Full Mock Python Test';
    } else if (body.category === 'retry_mistakes') {
      title = 'Practice Your Mistakes';
    }

    const recentlySeen = userId
      ? await repo.getUserRecentlySeenQuestionIds(userId)
      : new Set<string>();

    const { questions, questionMap } = await selectRandomizedQuestionsWithPool({
      category: body.category,
      dayNumber: body.dayNumber,
      difficulty: body.difficulty,
      count: requestedCount,
      recentlySeenQuestionIds: recentlySeen,
      mistakeQuestionIds: body.mistakeQuestionIds,
      fixedQuestionIds,
    }, publishedDays);

    if (questions.length === 0) {
      throw new HttpError(
        404,
        'No published questions available for this quiz selection.'
      );
    }

    const startedAt = new Date();
    const expiresAt = timeLimitSeconds
      ? new Date(startedAt.getTime() + timeLimitSeconds * 1000).toISOString()
      : null;

    const attempt: QuizAttemptRecord = {
      id: crypto.randomUUID(),
      userId,
      guestSessionId: userId ? null : body.guestSessionId || crypto.randomUUID(),
      title,
      category: body.category,
      topicId: body.dayNumber
        ? `day-${String(body.dayNumber).padStart(2, '0')}`
        : undefined,
      difficulty: body.difficulty,
      mode: userId ? body.mode : 'practice',
      status: 'in_progress',
      startedAt: startedAt.toISOString(),
      expiresAt,
      submittedAt: null,
      tabSwitchCount: 0,
      questions,
      answers: {},
      challengeToken: body.challengeToken,
    };

    await repo.createQuizAttempt(attempt);

    res.status(201).json({
      attemptId: attempt.id,
      guestSessionId: attempt.guestSessionId,
      title: attempt.title,
      category: attempt.category,
      mode: attempt.mode,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      totalQuestions: attempt.questions.length,
      questions: attempt.questions
        .map((aq) => sanitizeAttemptQuestionFromMap(aq, questionMap))
        .filter(Boolean),
    });
  } catch (err) {
    next(err);
  }
});

quizRouter.get('/attempt/:attemptId', async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getQuizAttempt(req.params.attemptId);
    if (!attempt) throw new HttpError(404, 'Attempt not found');

    const guestSessionId = req.query.guestSessionId as string | undefined;
    assertAttemptOwnership(attempt, req.authUser?.id, guestSessionId);

    const allQuestions = await repo.getQuestions({ questionIds: attempt.questions.map(q => q.questionId) });
    const questionMap = new Map(allQuestions.map((q) => [q.id, q]));

    res.json({
      attemptId: attempt.id,
      title: attempt.title,
      category: attempt.category,
      mode: attempt.mode,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      tabSwitchCount: attempt.tabSwitchCount,
      questions: attempt.questions
        .map((aq) => sanitizeAttemptQuestionFromMap(aq, questionMap))
        .filter(Boolean),
      savedAnswers: attempt.answers,
    });
  } catch (err) {
    next(err);
  }
});

quizRouter.patch('/attempt/:attemptId/answer', async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getQuizAttempt(req.params.attemptId);
    if (!attempt) throw new HttpError(404, 'Attempt not found');

    const body = saveAnswerSchema.parse(req.body);
    assertAttemptOwnership(attempt, req.authUser?.id, body.guestSessionId);

    if (attempt.status !== 'in_progress') {
      throw new HttpError(409, 'Attempt has already been finalized');
    }

    if (attempt.expiresAt && new Date(attempt.expiresAt).getTime() < Date.now()) {
      throw new HttpError(409, 'Quiz timer has expired');
    }

    const questionExists = attempt.questions.some(
      (q) => q.attemptQuestionId === body.attemptQuestionId
    );
    if (!questionExists) {
      throw new HttpError(400, 'Question does not belong to this attempt');
    }

    const prev = attempt.answers[body.attemptQuestionId];
    const nextAnswer = {
      attemptQuestionId: body.attemptQuestionId,
      selectedOptionIds: body.selectedOptionIds ?? prev?.selectedOptionIds,
      textAnswer: body.textAnswer ?? prev?.textAnswer,
      submittedCode: body.submittedCode ?? prev?.submittedCode,
      lineOrder: body.lineOrder ?? prev?.lineOrder,
      markedForReview: body.markedForReview ?? prev?.markedForReview ?? false,
      updatedAt: new Date().toISOString(),
    };

    const { tabSwitchCount } = await repo.saveQuizAnswer(
      attempt.id,
      nextAnswer,
      Boolean(body.tabSwitchIncrement)
    );

    res.json({
      saved: true,
      tabSwitchCount,
      answer: nextAnswer,
    });
  } catch (err) {
    next(err);
  }
});

quizRouter.post('/attempt/:attemptId/submit', async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getQuizAttempt(req.params.attemptId);
    if (!attempt) throw new HttpError(404, 'Attempt not found');

    const body = submitQuizSchema.parse(req.body ?? {});
    assertAttemptOwnership(attempt, req.authUser?.id, body.guestSessionId);

    if (attempt.status === 'submitted' || attempt.status === 'expired') {
      const existingResult = await repo.getQuizResult(attempt.id);
      if (existingResult) {
        res.json(existingResult);
        return;
      }
    }

    const isExpired =
      attempt.expiresAt && new Date(attempt.expiresAt).getTime() < Date.now();
    const finalStatus = isExpired ? 'expired' : 'submitted';

    // The app-wide 30s socket timeout is too short for sequential sandbox runs.
    // Extend only an owned submission with saved code, bounded by the quiz size.
    const codeCount = attempt.questions.filter(q =>
      attempt.answers[q.attemptQuestionId]?.submittedCode?.trim()
    ).length;
    if (codeCount > 0) res.setTimeout(30_000 + 25_000 * codeCount);

    const result = await gradeQuizAttempt(
      attempt,
      req.authUser?.displayName
    );

    if (res.headersSent || res.destroyed) return;

    let officialOutcome: Awaited<
      ReturnType<typeof applyOfficialDailyScoreOutcome>
    > | null = null;

    if (attempt.mode === 'official' && attempt.category === 'topic' && req.authUser) {
      officialOutcome = await applyOfficialDailyScoreOutcome({
        attempt,
        result,
      });
    } else if (req.authUser) {
      const gamification = await applyQuizGamification(req.authUser.id, result);
      result.xpEarned = gamification.xpEarned;
      result.newBadges = gamification.newBadges;
      result.levelAfter = {
        level: gamification.profile.currentLevel,
        title: gamification.profile.levelTitle,
        totalXp: gamification.profile.totalXp,
      };
      result.streakAfter = gamification.profile.currentStreak;
    }

    await repo.finalizeQuizAttempt(attempt.id, finalStatus, result);

    if (attempt.challengeToken) {
      await repo.updateFriendChallengeResult(attempt.challengeToken, {
        userId: req.authUser?.id ?? null,
        attemptId: attempt.id,
        score: result.marksObtained,
        timeTakenSeconds: result.timeTakenSeconds,
        completedAt: result.submittedAt,
      });
    }

    res.json({
      ...result,
      mode: attempt.mode,
      officialOutcome,
    });
  } catch (err) {
    next(err);
  }
});

quizRouter.get('/attempt/:attemptId/result', async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getQuizAttempt(req.params.attemptId);
    if (!attempt) throw new HttpError(404, 'Attempt not found');

    const guestSessionId = req.query.guestSessionId as string | undefined;
    assertAttemptOwnership(attempt, req.authUser?.id, guestSessionId);

    const result = await repo.getQuizResult(attempt.id);
    if (!result) {
      throw new HttpError(404, 'Result not available until submitted');
    }

    if (attempt.challengeToken) {
      const challenge = await repo.getFriendChallenge(attempt.challengeToken);
      if (challenge && challenge.status === 'open') {
        res.json({
          ...result,
          reviewHiddenReason:
            'Detailed explanations unlock once your friend completes the challenge or it expires.',
          review: [],
        });
        return;
      }
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});
