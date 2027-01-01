import {operatorQuestions} from './questions/operators.js';
import { assignmentQuestions } from './questions/assignment.js';
import { lessonCases } from './questions/lessonCases.js';
import { foundationQuestions } from './questions/foundation.js';
import { initialQuestionBank } from './questions/index.js';
import type {
  AdminAuditLog,
  QuizAttemptRecord,
  QuizResultSummary,
  StoredQuestion,
  StudentProfile,
  XpTransaction,
} from '../types/models.js';

export interface LevelRule {
  level: number;
  title: string;
  minXp: number;
}

export const CURRICULUM_TOPICS: Array<{ day: number; title: string }> = [
  { day: 1, title: 'Introduction to Python' },
  { day: 2, title: 'Python Installation & VS Code Setup' },
  { day: 3, title: 'First Program: Hello World' },
  { day: 4, title: 'Variables' },
  { day: 5, title: 'Data Types' },
  { day: 6, title: 'Type Conversion' },
  { day: 7, title: 'Input & Output' },
  { day: 8, title: 'Comments & Indentation' },
  { day: 9, title: 'Arithmetic Operators' },
  { day: 10, title: 'Comparison Operators' },
  { day: 11, title: 'Logical Operators' },
  { day: 12, title: 'Assignment Operators' },
  { day: 13, title: 'Membership & Identity Operators' },
  { day: 14, title: 'Strings' },
  { day: 15, title: 'String Indexing & Slicing' },
  { day: 16, title: 'String Methods' },
  { day: 17, title: 'String Formatting & F-Strings' },
  { day: 21, title: 'Python Elif Statement' },
  { day: 22, title: 'Nested If Conditions' },
  { day: 23, title: 'Python For Loop' },
];

export interface BadgeRule {
  id: string;
  title: string;
  description: string;
  rarity: 'bronze' | 'silver' | 'gold' | 'diamond';
}

export interface DailyChallengeRecord {
  dateIst: string;
  blueprintVersion: number;
  questionIds: string[];
  xpReward: number;
  timeLimitSeconds: number;
  participantAttemptIds: string[];
}

export interface FriendChallengeRecord {
  token: string;
  creatorId: string;
  creatorName: string;
  topicId?: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  questionCount: number;
  timeLimitSeconds: number;
  questionIds: string[];
  status: 'open' | 'completed' | 'expired';
  expiresAt: string;
  createdAt: string;
  participants: Array<{
    userId: string | null;
    displayName: string;
    attemptId: string | null;
    score: number | null;
    timeTakenSeconds: number | null;
    completedAt: string | null;
  }>;
}

export interface CertificateRecord {
  certificateCode: string;
  definitionId: string;
  title: string;
  userId: string;
  recipientName: string;
  rulesVersion: number;
  status: 'valid' | 'revoked';
  revokedReason?: string;
  issuedAt: string;
}

export const LEVELS: LevelRule[] = [
  { level: 1, title: 'Python Beginner', minXp: 0 },
  { level: 2, title: 'Code Explorer', minXp: 100 },
  { level: 3, title: 'Python Learner', minXp: 250 },
  { level: 4, title: 'Logic Builder', minXp: 500 },
  { level: 5, title: 'Python Coder', minXp: 1000 },
  { level: 6, title: 'Debugging Hero', minXp: 1750 },
  { level: 7, title: 'Coding Warrior', minXp: 2750 },
  { level: 8, title: 'Python Expert', minXp: 4000 },
  { level: 9, title: 'Python Champion', minXp: 6000 },
  { level: 10, title: 'Python Master', minXp: 10000 },
];

export const STARTER_BADGES: BadgeRule[] = [
  { id: 'first_steps', title: 'First Steps', description: 'Complete the first lesson.', rarity: 'bronze' },
  { id: 'hello_python', title: 'Hello Python', description: 'Complete Day 03.', rarity: 'bronze' },
  { id: 'quiz_rookie', title: 'Quiz Rookie', description: 'Complete the first quiz.', rarity: 'bronze' },
  { id: 'perfect_score', title: 'Perfect Score', description: 'Score 100% in an eligible quiz.', rarity: 'gold' },
  { id: 'coding_hero', title: 'Coding Hero', description: 'Solve the first coding challenge.', rarity: 'silver' },
  { id: 'debugging_master', title: 'Debugging Master', description: 'Complete five debugging challenges.', rarity: 'silver' },
  { id: 'daily_warrior', title: 'Daily Warrior', description: 'Complete seven daily challenges.', rarity: 'gold' },
  { id: 'consistent_learner', title: 'Consistent Learner', description: 'Maintain a 7-day learning streak.', rarity: 'silver' },
  { id: 'monthly_champion', title: 'Monthly Champion', description: 'Maintain a 30-day streak.', rarity: 'diamond' },
  { id: 'comeback_hero', title: 'Comeback Hero', description: 'Complete a mistake-revision session after a low score.', rarity: 'silver' },
  { id: 'challenge_champion', title: 'Challenge Champion', description: 'Win an eligible friend challenge.', rarity: 'gold' },
  { id: 'mock_test_warrior', title: 'Mock Test Warrior', description: 'Complete a mock examination.', rarity: 'gold' },
  { id: 'python_champion', title: 'Python Champion', description: 'Reach 6,000 total XP.', rarity: 'diamond' },
  { id: 'hundred_days_finisher', title: '100 Days Finisher', description: 'Complete the full published 100-day course requirements.', rarity: 'diamond' },
];

export const XP_CONFIG = {
  completeNoteFirstTime: 10,
  correctQuizAnswer: 5,
  completeTopicQuiz: 15,
  perfectQuizBonus: 25,
  completeDailyChallenge: 30,
  solveCodingChallenge: 20,
  completeMockTest: 40,
  firstFriendChallenge: 10,
  sevenDayStreakBonus: 50,
};

export interface RevisionConceptStat {
  topicId: string;
  conceptId: string;
  incorrectCount: number;
  correctedCount: number;
  mastered: boolean;
  lastPracticedAt: string;
}

class InMemoryPlatformStore {
  publishedNoteDays = new Set<number>([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  questions: StoredQuestion[] = [...initialQuestionBank, ...foundationQuestions, ...lessonCases, ...operatorQuestions, ...assignmentQuestions];
  attempts = new Map<string, QuizAttemptRecord>();
  results = new Map<string, QuizResultSummary>();
  profiles = new Map<string, StudentProfile>();
  xpLedger: XpTransaction[] = [];
  dailyChallenges = new Map<string, DailyChallengeRecord>();
  friendChallenges = new Map<string, FriendChallengeRecord>();
  certificates = new Map<string, CertificateRecord>();
  revisions = new Map<string, Map<string, RevisionConceptStat>>();
  auditLogs: AdminAuditLog[] = [];
  analyticsEvents: Array<{ eventName: string; userId?: string; metadata: Record<string, unknown>; createdAt: string }> = [];
  siteSettings: Record<string, unknown> = {
    maintenanceMode: false,
    tagline: 'Learn. Practice. Get Hired.',
    dailyQuizSize: 10,
    topicQuizSize: 10,
    extendedTopicQuizSize: 15,
    mixedQuizSize: 15,
    quickMockSize: 25,
    fullMockSize: 50,
  };

  getOrCreateProfile(userId: string, displayName = 'Python Learner', roles: StudentProfile['roles'] = ['student']): StudentProfile {
    const existing = this.profiles.get(userId);
    if (existing) return existing;
    const profile: StudentProfile = {
      id: userId,
      displayName,
      roles,
      leaderboardOptIn: true,
      mascotEnabled: true,
      soundEnabled: false,
      preferredExplanationLang: 'english',
      totalXp: 0,
      currentLevel: 1,
      levelTitle: 'Python Beginner',
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      activityDates: [],
      completedNoteDays: [],
      bookmarkedNoteDays: [],
      savedOpportunityIds: [],
      earnedBadges: [],
      accountStatus: 'active',
      createdAt: new Date().toISOString(),
    };
    this.profiles.set(userId, profile);
    return profile;
  }
}

export const platformStore = new InMemoryPlatformStore();
