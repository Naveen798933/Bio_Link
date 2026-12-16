import { z } from 'zod';

export const startQuizSchema = z.object({
  category: z.enum([
    'topic',
    'daily',
    'mixed',
    'coding',
    'beginner',
    'intermediate',
    'advanced',
    'mock_quick',
    'mock_full',
    'mock_coding',
    'retry_mistakes',
    'friend_challenge',
  ]),
  dayNumber: z.number().int().min(1).max(100).optional(),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  questionCount: z.number().int().min(1).max(50).optional(),
  mode: z.enum(['practice', 'official', 'competitive']).default('official'),
  guestSessionId: z.string().min(4).max(120).optional(),
  mistakeQuestionIds: z.array(z.string()).max(50).optional(),
  challengeToken: z.string().min(4).max(80).optional(),
});

export const saveAnswerSchema = z.object({
  attemptQuestionId: z.string().min(1),
  selectedOptionIds: z.array(z.string()).optional(),
  textAnswer: z.string().max(1000).optional(),
  submittedCode: z.string().max(16000).optional(),
  lineOrder: z.array(z.string()).optional(),
  markedForReview: z.boolean().optional(),
  guestSessionId: z.string().optional(),
  tabSwitchIncrement: z.boolean().optional(),
});

export const submitQuizSchema = z.object({
  guestSessionId: z.string().optional(),
});

export const codeExecutionSchema = z.object({
  attemptId: z.string().optional(),
  questionId: z.string().min(1),
  sourceCode: z.string().min(1).max(16000),
  stdin: z.string().max(2000).optional(),
  guestSessionId: z.string().optional(),
});

export const createFriendChallengeSchema = z.object({
  topicDay: z.number().int().min(1).max(100).optional(),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  questionCount: z.number().int().min(3).max(25).default(10),
  timeLimitSeconds: z.number().int().min(120).max(3600).default(600),
});

export const joinFriendChallengeSchema = z.object({
  guestName: z.string().min(1).max(40).optional(),
  guestSessionId: z.string().optional(),
});

export const claimCertificateSchema = z.object({
  definitionId: z.string().min(1),
  recipientName: z.string().min(2).max(80),
});

export const adminCreateQuestionSchema = z.object({
  dayNumber: z.number().int().min(1).max(100),
  conceptId: z.string().min(2).max(80),
  questionType: z.enum([
    'single_mcq',
    'multi_mcq',
    'true_false',
    'predict_output',
    'fill_blank',
    'complete_code',
    'find_error',
    'write_program',
    'rearrange_code',
  ]),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  questionText: z.string().min(5).max(2000),
  codeSnippet: z.string().max(4000).optional(),
  starterCode: z.string().max(4000).optional(),
  options: z
    .array(z.object({ id: z.string().min(1), text: z.string().min(1) }))
    .optional(),
  correctOptionIds: z.array(z.string()).optional(),
  acceptedTextAnswers: z.array(z.string()).optional(),
  referenceSolution: z.string().optional(),
  explanationEnglish: z.string().min(5),
  explanationTenglish: z.string().min(5),
  publicationStatus: z.enum(['draft', 'published', 'archived']).default('draft'),
});
