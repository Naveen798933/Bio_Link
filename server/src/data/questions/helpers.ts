import type {
  Difficulty,
  ParameterTemplateConfig,
  QuestionOption,
  QuestionType,
  StoredQuestion,
  TestCase,
} from '../../types/models.js';

const NOW = '2026-12-16T00:00:00.000Z';

export interface QuestionSeedInput {
  id: string;
  dayNumber: number;
  conceptId: string;
  questionType: QuestionType;
  difficulty: Difficulty;
  questionText: string;
  codeSnippet?: string;
  starterCode?: string;
  immutablePrefix?: string;
  options?: QuestionOption[];
  correctOptionIds?: string[];
  acceptedTextAnswers?: string[];
  referenceSolution?: string;
  lineOrderIds?: string[];
  sampleTestCases?: TestCase[];
  hiddenTestCases?: TestCase[];
  templateConfig?: ParameterTemplateConfig;
  explanationEnglish: string;
  explanationTenglish: string;
  wrongOptionExplanations?: Record<string, string>;
  exampleCode?: string;
  expectedOutput?: string;
  commonMistakes?: string[];
  maxMarks?: number;
  estimatedSeconds?: number;
  publicationStatus?: 'draft' | 'published';
}

export function makeQuestion(input: QuestionSeedInput): StoredQuestion {
  return {
    id: input.id,
    dayNumber: input.dayNumber,
    topicId: `day-${String(input.dayNumber).padStart(2, '0')}`,
    conceptId: input.conceptId,
    questionType: input.questionType,
    difficulty: input.difficulty,
    questionText: input.questionText,
    codeSnippet: input.codeSnippet,
    starterCode: input.starterCode,
    immutablePrefix: input.immutablePrefix,
    options: input.options,
    correctOptionIds: input.correctOptionIds,
    acceptedTextAnswers: input.acceptedTextAnswers,
    referenceSolution: input.referenceSolution,
    lineOrderIds: input.lineOrderIds,
    sampleTestCases: input.sampleTestCases,
    hiddenTestCases: input.hiddenTestCases,
    templateConfig: input.templateConfig,
    explanationEnglish: input.explanationEnglish,
    explanationTenglish: input.explanationTenglish,
    wrongOptionExplanations: input.wrongOptionExplanations,
    exampleCode: input.exampleCode,
    expectedOutput: input.expectedOutput,
    commonMistakes: input.commonMistakes,
    maxMarks: input.maxMarks ?? (input.questionType === 'write_program' || input.questionType === 'complete_code' ? 4 : 1),
    estimatedSeconds: input.estimatedSeconds ?? 45,
    relatedNoteDay: input.dayNumber,
    relatedVideoUrl: null,
    version: 1,
    publicationStatus: input.publicationStatus ?? 'published',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

export function mcqOptions(a: string, b: string, c: string, d: string): QuestionOption[] {
  return [
    { id: 'a', text: a },
    { id: 'b', text: b },
    { id: 'c', text: c },
    { id: 'd', text: d },
  ];
}

export function tfOptions(): QuestionOption[] {
  return [
    { id: 'true', text: 'True' },
    { id: 'false', text: 'False' },
  ];
}
