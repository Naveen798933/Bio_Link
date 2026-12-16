import { isPythonSandboxConfigured } from '../config/env.js';
import { CURRICULUM_TOPICS, LEVELS, STARTER_BADGES, XP_CONFIG } from '../data/store.js';
import { getRepository } from '../repositories/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { calculateBadgeTier } from './certificateService.js';
import {
  recordQualifyingActivityAndStreak,
  resolveLevel,
} from './gamificationService.js';
import { gradeQuizAttempt } from './gradingService.js';
import { fisherYatesShuffle, selectRandomizedQuestions } from './randomizationEngine.js';
import type {
  BadgeTier,
  GrandTestAttemptRecord,
  GrandTestResultSummary,
  GrandTestSectionScore,
  OfficialDailyCompletion,
  QuizAttemptQuestionRecord,
  QuizAttemptRecord,
  QuizResultSummary,
  SavedQuizAnswer,
  StoredQuestion,
} from '../types/models.js';

export const COURSE_ID = '100-days-of-python';
export const MAX_COURSE_DAYS = 100;
export const OFFICIAL_DAY_QUESTIONS = 10;
export const OFFICIAL_DAY_PASS_MARKS = 6;
export const GRAND_TEST_TOTAL_QUESTIONS = 40;
export const GRAND_TEST_SECTIONS = [
  'Basics',
  'Core',
  'Problem Solving',
  'Coding',
] as const;

export interface CourseProgressOverview {
  courseId: string;
  totalDays: number;
  publishedDaysCount: number;
  completedDaysCount: number;
  totalOfficialPoints: number;
  maxCoursePoints: number;
  grandTestUnlocked: boolean;
  grandTestPassed: boolean;
  hasConfirmedCertificateName: boolean;
  unlockBlockers: string[];
  nextUnlockedDay: number | null;
  milestones: Array<{ day: number; reached: boolean; label: string }>;
  days: Array<{
    day: number;
    title: string;
    status:
      | 'unpublished'
      | 'coming_soon'
      | 'locked'
      | 'available'
      | 'passed_locked';
    officialScore: number | null;
    maxScore: number;
    lockedAt: string | null;
  }>;
}

export async function getCourseRoadmapForUser(
  userId?: string | null
): Promise<CourseProgressOverview> {
  const repo = getRepository();
  const [notesCatalog, completions, profile, grandResults] = await Promise.all([
    repo.getNotesCatalog(true),
    userId ? repo.getOfficialCompletions(userId, COURSE_ID) : Promise.resolve([]),
    userId ? repo.getOrCreateProfile(userId) : Promise.resolve(null),
    userId ? repo.getGrandTestResults(userId, COURSE_ID) : Promise.resolve([]),
  ]);

  const completionMap = new Map<number, OfficialDailyCompletion>(
    completions.map((c) => [c.dayNumber, c])
  );
  const notesMap = new Map<number, Record<string, unknown>>(
    notesCatalog.map((n) => [Number(n.day ?? n.day_number), n])
  );

  const resolveNoteStatus = (note?: Record<string, unknown>): string => {
    if (!note) return 'unpublished';
    if (typeof note.status === 'string') return note.status;
    const nested = Array.isArray(note.notes) ? note.notes[0] : note.notes;
    if (nested && typeof (nested as Record<string, unknown>).status === 'string') {
      return String((nested as Record<string, unknown>).status);
    }
    return note.is_published ? 'published' : 'unpublished';
  };

  const publishedDays = notesCatalog
    .filter((n) => resolveNoteStatus(n) === 'published')
    .map((n) => Number(n.day ?? n.day_number))
    .sort((a, b) => a - b);

  let nextUnlockedDay: number | null = null;
  const days: CourseProgressOverview['days'] = [];

  for (let day = 1; day <= MAX_COURSE_DAYS; day++) {
    const note = notesMap.get(day);
    const topicTitle =
      String(note?.title || '') ||
      CURRICULUM_TOPICS.find((t) => t.day === day)?.title ||
      `Python Topic Day ${String(day).padStart(2, '0')}`;
    const noteStatus = resolveNoteStatus(note);
    const comp = completionMap.get(day);

    let status: CourseProgressOverview['days'][number]['status'] = 'unpublished';
    if (noteStatus === 'coming_soon') {
      status = 'coming_soon';
    } else if (noteStatus === 'published') {
      if (comp) {
        status = 'passed_locked';
      } else {
        const prevPassed = day === 1 || completionMap.has(day - 1);
        if (prevPassed) {
          status = 'available';
          if (nextUnlockedDay === null) nextUnlockedDay = day;
        } else {
          status = 'locked';
        }
      }
    }

    days.push({
      day,
      title: topicTitle,
      status,
      officialScore: comp?.officialScore ?? null,
      maxScore: 10,
      lockedAt: comp?.lockedAt ?? null,
    });
  }

  const totalOfficialPoints = completions.reduce(
    (sum, c) => sum + c.officialScore,
    0
  );
  const completedDaysCount = completions.length;
  const grandTestPassed = grandResults.some((r) => r.passed);
  const hasConfirmedCertificateName = Boolean(
    profile?.certificateName && profile.certificateNameConfirmedAt
  );

  const unlockBlockers: string[] = [];
  if (!userId) {
    unlockBlockers.push('Sign in with a verified student account');
  } else {
    if (completedDaysCount < MAX_COURSE_DAYS) {
      unlockBlockers.push(
        `Complete and pass all 100 official daily quizzes (${completedDaysCount}/100 completed)`
      );
    }
    if (totalOfficialPoints < 600) {
      unlockBlockers.push(
        `Reach at least 600 official course points (${totalOfficialPoints}/600)`
      );
    }
    if (!hasConfirmedCertificateName) {
      unlockBlockers.push('Confirm your Certificate Full Name in your Student Profile');
    }
  }

  const milestones = [10, 25, 50, 75, 100].map((m) => ({
    day: m,
    label: `Day ${m} Milestone`,
    reached: completedDaysCount >= m,
  }));

  return {
    courseId: COURSE_ID,
    totalDays: MAX_COURSE_DAYS,
    publishedDaysCount: publishedDays.length,
    completedDaysCount,
    totalOfficialPoints,
    maxCoursePoints: 1000,
    grandTestUnlocked: unlockBlockers.length === 0,
    grandTestPassed,
    hasConfirmedCertificateName,
    unlockBlockers,
    nextUnlockedDay,
    milestones,
    days,
  };
}

export async function assertCanStartOfficialDailyQuiz(
  userId: string,
  dayNumber: number
): Promise<void> {
  const repo = getRepository();
  const publishedDays = await repo.getPublishedNoteDays();
  if (!publishedDays.includes(dayNumber)) {
    throw new HttpError(403, `Day ${dayNumber} is not published yet.`);
  }
  const existing = await repo.getOfficialCompletionForDay(
    userId,
    COURSE_ID,
    dayNumber
  );
  if (existing) {
    throw new HttpError(
      409,
      `Day ${dayNumber} official score (${existing.officialScore}/10) is already permanently locked. Use Practice Mode to keep practicing.`
    );
  }
  if (dayNumber > 1) {
    const prev = await repo.getOfficialCompletionForDay(
      userId,
      COURSE_ID,
      dayNumber - 1
    );
    if (!prev) {
      throw new HttpError(
        403,
        `Pass Day ${dayNumber - 1} official quiz (minimum ${OFFICIAL_DAY_PASS_MARKS}/10) to unlock Day ${dayNumber}.`
      );
    }
  }
}

export async function applyOfficialDailyScoreOutcome(params: {
  attempt: QuizAttemptRecord;
  result: QuizResultSummary;
}): Promise<{
  passed: boolean;
  officialScore: number;
  lockedNow: boolean;
  totalOfficialPoints: number;
  unlockedNextDay: number | null;
}> {
  const { attempt, result } = params;
  if (attempt.mode !== 'official' || !attempt.userId || !attempt.topicId) {
    return {
      passed: false,
      officialScore: 0,
      lockedNow: false,
      totalOfficialPoints: 0,
      unlockedNextDay: null,
    };
  }

  const dayNumber = Number(attempt.topicId.replace('day-', ''));
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > MAX_COURSE_DAYS) {
    return {
      passed: false,
      officialScore: 0,
      lockedNow: false,
      totalOfficialPoints: 0,
      unlockedNextDay: null,
    };
  }

  const repo = getRepository();
  // Official daily scoring: strictly 1 point per fully correct answer (0..10)
  const scoreOutOfTen = Math.min(10, Math.max(0, result.correctCount));
  result.marksObtained = scoreOutOfTen;
  result.maxMarks = 10;
  result.percentage = Number(((scoreOutOfTen / 10) * 100).toFixed(1));

  if (scoreOutOfTen < OFFICIAL_DAY_PASS_MARKS) {
    const existingCompletions = await repo.getOfficialCompletions(
      attempt.userId,
      COURSE_ID
    );
    const totalPts = existingCompletions.reduce(
      (sum, c) => sum + c.officialScore,
      0
    );
    return {
      passed: false,
      officialScore: scoreOutOfTen,
      lockedNow: false,
      totalOfficialPoints: totalPts,
      unlockedNextDay: null,
    };
  }

  // Pass >= 6/10 -> atomically lock official completion (idempotent if already locked)
  const lockOutcome = await repo.lockOfficialDailyCompletion({
    userId: attempt.userId,
    courseId: COURSE_ID,
    dayNumber,
    passingAttemptId: attempt.id,
    officialScore: scoreOutOfTen,
  });

  if (lockOutcome.inserted) {
    const xpAward = XP_CONFIG.completeTopicQuiz + scoreOutOfTen * 3;
    const xpRes = await repo.awardXpIdempotent(
      attempt.userId,
      'official_daily_pass',
      xpAward,
      `official_pass:${attempt.userId}:day-${dayNumber}`,
      { dayNumber, officialScore: scoreOutOfTen }
    );
    await recordQualifyingActivityAndStreak(
      attempt.userId,
      'official_daily_pass'
    );
    result.xpEarned = xpRes.awarded;
    result.levelAfter = {
      level: xpRes.profile.currentLevel,
      title: xpRes.profile.levelTitle,
      totalXp: xpRes.profile.totalXp,
    };
    result.streakAfter = xpRes.profile.currentStreak;
  }

  const allCompletions = await repo.getOfficialCompletions(
    attempt.userId,
    COURSE_ID
  );
  const totalPts = allCompletions.reduce((sum, c) => sum + c.officialScore, 0);
  const publishedDays = await repo.getPublishedNoteDays();
  const unlockedNextDay = publishedDays.includes(dayNumber + 1)
    ? dayNumber + 1
    : null;

  return {
    passed: true,
    officialScore: lockOutcome.record.officialScore,
    lockedNow: lockOutcome.inserted,
    totalOfficialPoints: totalPts,
    unlockedNextDay,
  };
}

function classifyQuestionSection(
  q: StoredQuestion
): (typeof GRAND_TEST_SECTIONS)[number] {
  if (
    q.questionType === 'write_program' ||
    q.questionType === 'complete_code' ||
    q.questionType === 'rearrange_code'
  ) {
    return 'Coding';
  }
  if (
    q.questionType === 'predict_output' ||
    q.questionType === 'find_error' ||
    q.difficulty === 'advanced'
  ) {
    return 'Problem Solving';
  }
  if (q.difficulty === 'intermediate' || q.dayNumber > 4) {
    return 'Core';
  }
  return 'Basics';
}

export async function startGrandTestAttemptForUser(
  userId: string
): Promise<GrandTestAttemptRecord> {
  const repo = getRepository();
  const roadmap = await getCourseRoadmapForUser(userId);
  if (!roadmap.grandTestUnlocked) {
    throw new HttpError(403, roadmap.unlockBlockers[0] || 'Grand Final Assessment is locked.');
  }

  // Resume active in-progress attempt if not expired
  const existing = await repo.getActiveGrandTestAttempt(userId, COURSE_ID);
  if (existing && new Date(existing.expiresAt).getTime() > Date.now()) {
    return existing;
  }

  const publishedDays = new Set(await repo.getPublishedNoteDays());
  const sandboxReady = isPythonSandboxConfigured();
  const allPublished = (await repo.getQuestions({ publishedOnly: true })).filter(
    (q) =>
      publishedDays.has(q.dayNumber) &&
      (sandboxReady ||
        (q.questionType !== 'write_program' &&
          q.questionType !== 'complete_code'))
  );
  const recentlySeen = await repo.getUserRecentlySeenQuestionIds(userId);

  const selectedWithSection: Array<
    QuizAttemptQuestionRecord & { section: string }
  > = [];
  const usedIds = new Set<string>();

  for (const section of GRAND_TEST_SECTIONS) {
    const preferred = allPublished.filter(
      (q) => !usedIds.has(q.id) && classifyQuestionSection(q) === section
    );
    const fallback = allPublished.filter((q) => !usedIds.has(q.id));
    const unseenFirst = fisherYatesShuffle(
      preferred.filter((q) => !recentlySeen.has(q.id))
    );
    const seenBackup = fisherYatesShuffle(
      preferred.filter((q) => recentlySeen.has(q.id))
    );
    const mergedPool = [...unseenFirst, ...seenBackup, ...fisherYatesShuffle(fallback)];
    const pickedIds: string[] = [];
    for (const candidate of mergedPool) {
      if (!usedIds.has(candidate.id) && !pickedIds.includes(candidate.id)) {
        pickedIds.push(candidate.id);
      }
      if (pickedIds.length >= 10) break;
    }

    const chosen = await selectRandomizedQuestions({
      category: 'mixed',
      count: pickedIds.length,
      fixedQuestionIds: pickedIds,
      recentlySeenQuestionIds: recentlySeen,
    });
    for (const item of chosen) {
      usedIds.add(item.questionId);
      selectedWithSection.push({
        ...item,
        displayOrder: selectedWithSection.length + 1,
        section,
      });
    }
  }

  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + 60 * 60 * 1000);
  const attempt: GrandTestAttemptRecord = {
    id: crypto.randomUUID(),
    userId,
    definitionId: 'grand-test-100-days-python',
    courseId: COURSE_ID,
    status: 'in_progress',
    questions: selectedWithSection,
    answers: {},
    startedAt: startedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    submittedAt: null,
    tabSwitchCount: 0,
  };

  await repo.createGrandTestAttempt(attempt);
  return attempt;
}

export async function finalizeGrandTestAttemptForUser(params: {
  attempt: GrandTestAttemptRecord;
  finalAnswers?: Record<string, Partial<SavedQuizAnswer>>;
  expired?: boolean;
}): Promise<GrandTestResultSummary> {
  const repo = getRepository();
  const { attempt } = params;

  if (params.finalAnswers) {
    for (const [aqId, partial] of Object.entries(params.finalAnswers)) {
      const merged: SavedQuizAnswer = {
        attemptQuestionId: aqId,
        selectedOptionIds: partial.selectedOptionIds,
        textAnswer: partial.textAnswer,
        submittedCode: partial.submittedCode,
        lineOrder: partial.lineOrder,
        markedForReview: Boolean(partial.markedForReview),
        updatedAt: new Date().toISOString(),
      };
      attempt.answers[aqId] = merged;
    }
  }

  const tempQuizAttempt: QuizAttemptRecord = {
    id: attempt.id,
    userId: attempt.userId,
    guestSessionId: null,
    title: '100 Days of Python — Grand Final Assessment',
    category: 'mock_full',
    mode: 'official',
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    submittedAt: null,
    tabSwitchCount: attempt.tabSwitchCount,
    questions: attempt.questions.map((q) => ({
      attemptQuestionId: q.attemptQuestionId,
      questionId: q.questionId,
      version: q.version,
      displayOrder: q.displayOrder,
      optionOrder: q.optionOrder,
      generatedParams: q.generatedParams,
    })),
    answers: attempt.answers,
  };

  const graded = await gradeQuizAttempt(tempQuizAttempt);
  // Each question in Grand Test = 1 point when fully correct (40 max, pass >= 24)
  const marksObtained = graded.correctCount;
  const maximumMarks = attempt.questions.length || 40;
  const percentage = Number(((marksObtained / maximumMarks) * 100).toFixed(2));
  const passed = marksObtained >= 24;
  const badgeTier: BadgeTier | null = calculateBadgeTier(
    marksObtained,
    maximumMarks
  );

  const reviewByAq = new Map(
    graded.review.map((r) => [r.attemptQuestionId, r])
  );
  const sectionScores: GrandTestSectionScore[] = GRAND_TEST_SECTIONS.map(
    (section) => {
      const sectionItems = attempt.questions.filter(
        (q) => q.section === section
      );
      const correct = sectionItems.filter(
        (q) => reviewByAq.get(q.attemptQuestionId)?.isCorrect
      ).length;
      const total = sectionItems.length || 10;
      return {
        section,
        correct,
        total,
        percentage: Number(((correct / total) * 100).toFixed(1)),
      };
    }
  );

  const completions = await repo.getOfficialCompletions(
    attempt.userId,
    COURSE_ID
  );
  const totalCoursePoints = completions.reduce(
    (sum, c) => sum + c.officialScore,
    0
  );

  const summary: GrandTestResultSummary = {
    attemptId: attempt.id,
    userId: attempt.userId,
    courseId: attempt.courseId,
    marksObtained,
    maximumMarks,
    percentage,
    passed,
    badgeTier,
    sectionScores,
    totalCoursePoints,
    timeTakenSeconds: graded.timeTakenSeconds,
    evaluatedAt: new Date().toISOString(),
    review: graded.review,
  };

  await repo.finalizeGrandTestAttempt(
    attempt.id,
    params.expired ? 'expired' : 'submitted',
    summary
  );

  if (passed && badgeTier) {
    const profile = await repo.getOrCreateProfile(attempt.userId);
    await repo.awardXpIdempotent(
      attempt.userId,
      'grand_test_pass',
      250,
      `grand_test_pass:${attempt.userId}:${attempt.id}`,
      { badgeTier, marksObtained }
    );
    await recordQualifyingActivityAndStreak(attempt.userId, 'grand_test_pass');
    // Verify level consistency
    const resolved = resolveLevel(profile.totalXp);
    if (!LEVELS.some((l) => l.level === resolved.level)) {
      await repo.grantBadge(attempt.userId, STARTER_BADGES[0].id);
    }
  }

  return summary;
}
