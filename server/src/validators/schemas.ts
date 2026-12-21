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
  sampleTestCases: z
    .array(
      z.object({
        id: z.string().optional(),
        stdin: z.string().default(''),
        expectedOutput: z.string().min(1),
        isHidden: z.boolean().default(false),
        marksWeight: z.number().int().min(1).default(1),
        normalizeWhitespace: z.boolean().default(true),
      })
    )
    .optional(),
  hiddenTestCases: z
    .array(
      z.object({
        id: z.string().optional(),
        stdin: z.string().default(''),
        expectedOutput: z.string().min(1),
        isHidden: z.boolean().default(true),
        marksWeight: z.number().int().min(1).default(1),
        normalizeWhitespace: z.boolean().default(true),
      })
    )
    .optional(),
  exampleCode: z.string().max(4000).optional(),
  expectedOutput: z.string().max(2000).optional(),
  maxMarks: z.number().int().min(1).max(20).default(1),
  estimatedSeconds: z.number().int().min(10).max(1800).default(45),
  explanationEnglish: z.string().min(3),
  explanationTenglish: z.string().optional(),
  publicationStatus: z.enum(['draft', 'published', 'archived']).default('draft'),
});

const optionalHttpUrl = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || /^https?:\/\/.+/i.test(v) || v.startsWith('/'),
    'URL must start with https:// or http://'
  )
  .nullable()
  .optional();

export const adminCompanySchema = z.object({
  id: z.string().optional(),
  slug: z.string().max(100).optional(),
  name: z.string().trim().min(1, 'Company name is required').max(120),
  logo: optionalHttpUrl,
  brandColor: z.string().max(24).default('#3776AB'),
  industry: z.string().trim().min(1, 'Industry is required').max(120),
  shortDescription: z.string().max(400).default(''),
  fullDescription: z.string().max(4000).default(''),
  businessActivities: z.string().max(2000).optional().nullable(),
  website: optionalHttpUrl,
  careersUrl: optionalHttpUrl,
  isActive: z.boolean().default(true),
  isIllustrative: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
});

export const adminOpportunitySchema = z.object({
  id: z.string().optional(),
  slug: z.string().max(120).optional(),
  companyId: z.string().min(1, 'Select or create a company'),
  role: z.string().trim().min(2, 'Role title is required').max(160),
  opportunityType: z.enum(['job', 'internship']).default('job'),
  employmentType: z.string().trim().min(1).max(80).default('Full-Time'),
  department: z.string().max(120).optional().nullable(),
  description: z.string().max(8000).default(''),
  responsibilities: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  preferredSkills: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default([]),
  experience: z.string().max(120).default('0-2 years'),
  isFresherEligible: z.boolean().default(true),
  qualification: z.string().max(240).optional().nullable(),
  eligibleDegrees: z.array(z.string()).default([]),
  branches: z.array(z.string()).default([]),
  eligibleBatches: z.array(z.string()).default([]),
  location: z.string().trim().min(1, 'Location is required').max(160),
  locations: z.array(z.string()).default([]),
  workMode: z.enum(['Remote', 'Hybrid', 'On-site', 'Not Disclosed']).default('Not Disclosed'),
  salary: z.string().max(120).optional().nullable(),
  stipend: z.string().max(120).optional().nullable(),
  selectionProcess: z.array(z.string()).default([]),
  additionalRequirements: z.string().max(2000).optional().nullable(),
  applyUrl: optionalHttpUrl,
  sourceUrl: optionalHttpUrl,
  applicationPlatform: z.string().max(80).optional().nullable(),
  postedDate: z.string().max(32).optional().nullable(),
  expiryDate: z.string().max(32).optional().nullable(),
  lastVerifiedAt: z.string().max(48).optional().nullable(),
  scheduledPublishAt: z.string().max(48).optional().nullable(),
  status: z
    .enum(['draft', 'scheduled', 'active', 'closed', 'demo_preview', 'archived'])
    .default('draft'),
  featured: z.boolean().default(false),
});

export const adminAnnouncementSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(2000),
  ctaLabel: z.string().max(60).optional().nullable(),
  ctaUrl: optionalHttpUrl,
  placement: z
    .enum(['homepage', 'notes', 'quizzes', 'careers', 'global'])
    .default('homepage'),
  priority: z.number().int().min(0).max(100).default(0),
  status: z.enum(['draft', 'scheduled', 'published', 'archived']).default('published'),
  isActive: z.boolean().optional(),
  startsAt: z.string().max(48).optional().nullable(),
  endsAt: z.string().max(48).optional().nullable(),
});
