import crypto from 'node:crypto';
import { Router } from 'express';
import { LEVELS, STARTER_BADGES, XP_CONFIG } from '../data/store.js';
import { getRepository } from '../repositories/index.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import {
  computeSmartRevision,
  getOrCreateTodayDailyChallenge,
  getSecondsUntilNextIstMidnight,
  recordQualifyingActivityAndStreak,
} from '../services/gamificationService.js';
import { selectRandomizedQuestions } from '../services/randomizationEngine.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  createFriendChallengeSchema,
  joinFriendChallengeSchema,
} from '../validators/schemas.js';

export const studentRouter = Router();
export const challengeRouter = Router();
export const leaderboardRouter = Router();
export const certificateRouter = Router();

studentRouter.use(requireAuth);

studentRouter.get('/dashboard', async (req, res, next) => {
  try {
    const repo = getRepository();
    const [profile, userResults, revision] = await Promise.all([
      repo.getOrCreateProfile(
        req.authUser!.id,
        req.authUser!.displayName,
        req.authUser!.roles
      ),
      repo.getUserQuizHistory(req.authUser!.id),
      computeSmartRevision(req.authUser!.id),
    ]);

    const avgAccuracy =
      userResults.length > 0
        ? Number(
            (
              userResults.reduce((acc, r) => acc + r.accuracy, 0) /
              userResults.length
            ).toFixed(1)
          )
        : 0;

    const nextLevel = LEVELS.find((l) => l.minXp > profile.totalXp) ?? null;

    res.json({
      profile,
      nextLevel,
      stats: {
        notesCompleted: profile.completedNoteDays.length,
        quizzesCompleted: userResults.length,
        averageAccuracy: avgAccuracy,
        badgesEarned: profile.earnedBadges.length,
        totalBadges: STARTER_BADGES.length,
      },
      revision,
      recentResults: userResults.slice(0, 8),
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/xp', async (req, res, next) => {
  try {
    const repo = getRepository();
    const [profile, transactions] = await Promise.all([
      repo.getOrCreateProfile(req.authUser!.id),
      repo.getXpTransactions(req.authUser!.id),
    ]);
    res.json({
      totalXp: profile.totalXp,
      level: profile.currentLevel,
      levelTitle: profile.levelTitle,
      transactions,
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/badges', async (req, res, next) => {
  try {
    const profile = await getRepository().getOrCreateProfile(req.authUser!.id);
    res.json({
      badges: STARTER_BADGES.map((badge) => {
        const earned = profile.earnedBadges.find((e) => e.badgeId === badge.id);
        return {
          ...badge,
          unlocked: Boolean(earned),
          earnedAt: earned?.earnedAt ?? null,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/streak', async (req, res, next) => {
  try {
    const profile = await getRepository().getOrCreateProfile(req.authUser!.id);
    res.json({
      currentStreak: profile.currentStreak,
      longestStreak: profile.longestStreak,
      lastActiveDate: profile.lastActiveDate,
      activityDates: profile.activityDates,
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/history', async (req, res, next) => {
  try {
    const history = await getRepository().getUserQuizHistory(req.authUser!.id);
    res.json({ history });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/revision', async (req, res, next) => {
  try {
    res.json(await computeSmartRevision(req.authUser!.id));
  } catch (err) {
    next(err);
  }
});

studentRouter.post('/notes/:day/complete', async (req, res, next) => {
  try {
    const repo = getRepository();
    const day = Number(req.params.day);
    const publishedDays = await repo.getPublishedNoteDays();
    if (!Number.isInteger(day) || !publishedDays.includes(day)) {
      throw new HttpError(400, 'Invalid or unpublished lesson day');
    }

    await repo.markNoteCompleted(req.authUser!.id, day);

    const xpRes = await repo.awardXpIdempotent(
      req.authUser!.id,
      'note_completed',
      XP_CONFIG.completeNoteFirstTime,
      `note_complete:${req.authUser!.id}:day-${day}`,
      { day }
    );
    const streakRes = await recordQualifyingActivityAndStreak(
      req.authUser!.id,
      'note_completed'
    );

    const unlocked: string[] = [];
    if (await repo.grantBadge(req.authUser!.id, 'first_steps')) {
      unlocked.push('first_steps');
    }
    if (day === 3 && (await repo.grantBadge(req.authUser!.id, 'hello_python'))) {
      unlocked.push('hello_python');
    }

    const updated = await repo.getOrCreateProfile(req.authUser!.id);
    res.json({
      day,
      xpAwarded: xpRes.awarded + streakRes.bonusAwarded,
      totalXp: updated.totalXp,
      currentStreak: updated.currentStreak,
      newBadges: unlocked,
    });
  } catch (err) {
    next(err);
  }
});

// Guest progress can be merged into an authenticated account without awarding XP.
studentRouter.post('/notes/:day/progress', async (req, res, next) => {
  try {
    const repo = getRepository();
    const day = Number(req.params.day);
    const publishedDays = await repo.getPublishedNoteDays();
    if (!Number.isInteger(day) || !publishedDays.includes(day)) {
      throw new HttpError(400, 'Invalid or unpublished lesson day');
    }
    await repo.markNoteCompleted(req.authUser!.id, day);
    res.json({ day, completed: true });
  } catch (err) {
    next(err);
  }
});

studentRouter.delete('/notes/:day/complete', async (req, res, next) => {
  try {
    const day = Number(req.params.day);
    if (!Number.isInteger(day) || day < 1 || day > 100) {
      throw new HttpError(400, 'Invalid day');
    }
    await getRepository().unmarkNoteCompleted(req.authUser!.id, day);
    res.json({ day, completed: false });
  } catch (err) {
    next(err);
  }
});

studentRouter.post('/notes/:day/bookmark', async (req, res, next) => {
  try {
    const day = Number(req.params.day);
    if (!Number.isInteger(day) || day < 1 || day > 100) {
      throw new HttpError(400, 'Invalid day');
    }
    const requestedState = req.body?.bookmarked;
    if (typeof requestedState === 'boolean') {
      await getRepository().setNoteBookmark(req.authUser!.id, day, requestedState);
      res.json({ day, bookmarked: requestedState });
      return;
    }
    // Backward-compatible toggle for any older clients.
    const bookmarked = await getRepository().toggleNoteBookmark(req.authUser!.id, day);
    res.json({ day, bookmarked });
  } catch (err) {
    next(err);
  }
});

studentRouter.post('/opportunities/:id/save', async (req, res, next) => {
  try {
    const opportunityId = String(req.params.id);
    const requestedState = req.body?.saved;
    if (typeof requestedState === 'boolean') {
      await getRepository().setSavedOpportunity(req.authUser!.id, opportunityId, requestedState);
      res.json({ opportunityId, saved: requestedState });
      return;
    }
    // Backward-compatible toggle for any older clients.
    const saved = await getRepository().toggleSavedOpportunity(req.authUser!.id, opportunityId);
    res.json({ opportunityId, saved });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// DAILY & FRIEND CHALLENGES
// ============================================================================

challengeRouter.get('/daily', async (req, res, next) => {
  try {
    const repo = getRepository();
    const daily = await getOrCreateTodayDailyChallenge();
    const completedToday = req.authUser
      ? await repo.hasUserCompletedDaily(req.authUser.id, daily.dateIst)
      : false;

    res.json({
      dateIst: daily.dateIst,
      blueprintVersion: daily.blueprintVersion,
      questionCount: daily.questionIds.length,
      xpReward: daily.xpReward,
      timeLimitSeconds: daily.timeLimitSeconds,
      secondsUntilNextReset: getSecondsUntilNextIstMidnight(),
      completedToday,
      participantCount: daily.participantAttemptIds.length,
    });
  } catch (err) {
    next(err);
  }
});

challengeRouter.post('/friend', requireAuth, async (req, res, next) => {
  try {
    const repo = getRepository();
    const body = createFriendChallengeSchema.parse(req.body);
    const publishedDays = await repo.getPublishedNoteDays();
    if (body.topicDay && !publishedDays.includes(body.topicDay)) {
      throw new HttpError(400, 'Selected topic is not published yet');
    }

    const selected = await selectRandomizedQuestions({
      category: body.topicDay ? 'topic' : 'mixed',
      dayNumber: body.topicDay,
      difficulty: body.difficulty,
      count: body.questionCount,
    });

    if (selected.length === 0) {
      throw new HttpError(404, 'Not enough published questions for this challenge');
    }

    const token = crypto.randomBytes(12).toString('base64url');
    const createdAt = new Date();
    const expiresAt = new Date(
      createdAt.getTime() + 48 * 60 * 60 * 1000
    ).toISOString();

    await repo.createFriendChallenge({
      token,
      creatorId: req.authUser!.id,
      creatorName: req.authUser!.displayName,
      topicId: body.topicDay
        ? `day-${String(body.topicDay).padStart(2, '0')}`
        : undefined,
      difficulty: body.difficulty,
      questionCount: selected.length,
      timeLimitSeconds: body.timeLimitSeconds,
      questionIds: selected.map((q) => q.questionId),
      status: 'open',
      expiresAt,
      createdAt: createdAt.toISOString(),
      participants: [
        {
          userId: req.authUser!.id,
          displayName: req.authUser!.displayName,
          attemptId: null,
          score: null,
          timeTakenSeconds: null,
          completedAt: null,
        },
      ],
    });

    res.status(201).json({
      token,
      shareUrl: `/challenge/${token}`,
      expiresAt,
      questionCount: selected.length,
    });
  } catch (err) {
    next(err);
  }
});

challengeRouter.get('/:token', async (req, res, next) => {
  try {
    const challenge = await getRepository().getFriendChallenge(req.params.token);
    if (!challenge) throw new HttpError(404, 'Challenge not found');
    res.json({
      token: challenge.token,
      creatorName: challenge.creatorName,
      topicId: challenge.topicId,
      difficulty: challenge.difficulty,
      questionCount: challenge.questionCount,
      timeLimitSeconds: challenge.timeLimitSeconds,
      status: challenge.status,
      expiresAt: challenge.expiresAt,
      participantsCount: challenge.participants.length,
    });
  } catch (err) {
    next(err);
  }
});

challengeRouter.post('/:token/join', async (req, res, next) => {
  try {
    const repo = getRepository();
    const challenge = await repo.getFriendChallenge(req.params.token);
    if (!challenge) throw new HttpError(404, 'Challenge not found');
    if (new Date(challenge.expiresAt).getTime() < Date.now()) {
      throw new HttpError(410, 'Challenge has expired');
    }

    const body = joinFriendChallengeSchema.parse(req.body ?? {});
    const userId = req.authUser?.id ?? null;
    const displayName =
      req.authUser?.displayName || body.guestName || 'Guest Challenger';

    const alreadyJoined = userId
      ? challenge.participants.some((p) => p.userId === userId)
      : false;

    if (!alreadyJoined) {
      if (challenge.participants.length >= 2) {
        throw new HttpError(409, 'Challenge already has maximum participants');
      }
      await repo.joinFriendChallenge(challenge.token, { userId, displayName });
    }

    res.json({
      joined: true,
      token: challenge.token,
      questionCount: challenge.questionCount,
      timeLimitSeconds: challenge.timeLimitSeconds,
    });
  } catch (err) {
    next(err);
  }
});

challengeRouter.get('/:token/result', async (req, res, next) => {
  try {
    const challenge = await getRepository().getFriendChallenge(req.params.token);
    if (!challenge) throw new HttpError(404, 'Challenge not found');

    const completed = challenge.participants
      .filter((p) => p.completedAt !== null && p.score !== null)
      .sort((a, b) => {
        if ((b.score ?? 0) !== (a.score ?? 0)) {
          return (b.score ?? 0) - (a.score ?? 0);
        }
        return (a.timeTakenSeconds ?? 999999) - (b.timeTakenSeconds ?? 999999);
      });

    let winnerName: string | null = null;
    let isDraw = false;
    if (completed.length >= 2) {
      if (
        completed[0].score === completed[1].score &&
        completed[0].timeTakenSeconds === completed[1].timeTakenSeconds
      ) {
        isDraw = true;
      } else {
        winnerName = completed[0].displayName;
      }
    }

    res.json({
      token: challenge.token,
      status: challenge.status,
      participants: challenge.participants.map((p) => ({
        displayName: p.displayName,
        score: p.score,
        timeTakenSeconds: p.timeTakenSeconds,
        completedAt: p.completedAt,
      })),
      winnerName,
      isDraw,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// LEADERBOARDS
// ============================================================================

leaderboardRouter.get('/:type', async (req, res, next) => {
  try {
    const boardType = req.params.type;
    const valid = ['daily', 'weekly', 'monthly', 'all-time', 'coding', 'mock'];
    if (!valid.includes(boardType)) {
      throw new HttpError(400, 'Invalid leaderboard category');
    }

    const entries = await getRepository().getLeaderboard(
      boardType,
      req.authUser?.id
    );
    res.json({
      boardType,
      entries,
      totalParticipants: entries.length,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// DIGITAL CERTIFICATES (WITH PRIVATE STORAGE SIGNED DOWNLOADS)
// ============================================================================

certificateRouter.get('/', async (req, res, next) => {
  try {
    const userCerts = req.authUser
      ? await getRepository().listUserCertificates(req.authUser.id)
      : [];

    res.json({
      definitions: [
        {
          id: 'python-fundamentals',
          title: 'Python Fundamentals Completion',
          description:
            'Complete Days 01–07 lessons and pass a Mock or Topic assessment with 70%+.',
        },
        {
          id: 'python-quiz-achievement',
          title: 'Python Quiz Achievement',
          description:
            'Complete at least 5 verified quizzes with 75%+ average accuracy.',
        },
      ],
      issued: userCerts,
    });
  } catch (err) {
    next(err);
  }
});

certificateRouter.post('/claim', requireAuth, async (_req, _res, next) => {
  next(
    new HttpError(
      403,
      'Official 100 Days of Python certificates are automatically issued only after completing all 100 official daily quizzes (>= 600 points) and passing the 40-question Grand Final Assessment (>= 24/40).'
    )
  );
});

certificateRouter.get('/verify/:certificateId', async (req, res, next) => {
  try {
    const cert = await getRepository().getCertificateByCode(
      req.params.certificateId
    );
    if (!cert) throw new HttpError(404, 'Certificate not found');

    res.json({
      certificateCode: cert.certificateCode,
      title: cert.title,
      recipientName: cert.recipientName,
      status: cert.status,
      revokedReason: cert.revokedReason ?? null,
      issuedAt: cert.issuedAt,
      issuer: 'Python Mama (Learning & Achievement Certificate)',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Generates an authenticated short-lived signed URL for files stored in the
 * private `certificates` Supabase Storage bucket.
 */
certificateRouter.get(
  '/:certificateId/download-url',
  requireAuth,
  async (req, res, next) => {
    try {
      const cert = await getRepository().getCertificateByCode(
        String(req.params.certificateId)
      );
      if (!cert) throw new HttpError(404, 'Certificate not found');
      if (cert.userId !== req.authUser!.id) {
        throw new HttpError(403, 'You do not own this certificate');
      }

      const supabase = getSupabaseAdmin();
      if (!supabase) {
        throw new HttpError(503, 'Storage service unavailable');
      }

      const storagePath = `${cert.userId}/${cert.certificateCode}.pdf`;
      const { data, error } = await supabase.storage
        .from('certificates')
        .createSignedUrl(storagePath, 60);

      if (error || !data?.signedUrl) {
        throw new HttpError(
          404,
          'PDF file not yet stored in certificates bucket (client PDF export available).'
        );
      }
      res.json({ signedUrl: data.signedUrl, expiresInSeconds: 60 });
    } catch (err) {
      next(err);
    }
  }
);
