import crypto from 'node:crypto';
import type {
  Difficulty,
  PublicAttemptQuestion,
  QuestionOption,
  QuizAttemptQuestionRecord,
  QuizCategory,
  StoredQuestion,
} from '../types/models.js';
import { getRepository } from '../repositories/index.js';

/**
 * Unbiased cryptographic Fisher–Yates shuffle.
 */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generateParametersForQuestion(
  question: StoredQuestion
): Record<string, string | number> | undefined {
  if (!question.templateConfig) return undefined;

  switch (question.templateConfig.type) {
    case 'arithmetic_pair': {
      const a = crypto.randomInt(4, 29);
      const b = crypto.randomInt(3, 19);
      return {
        a,
        b,
        sum: a + b,
        concat: `${a}${b}`,
      };
    }
    case 'type_cast_pair': {
      const a = crypto.randomInt(5, 25);
      const b = crypto.randomInt(2, 18);
      return {
        a: String(a),
        b: String(b),
        sum: a + b,
        concat: `${a}${b}`,
      };
    }
    case 'type_check_literal': {
      const choices = [
        { literal: '42', expectedClass: "<class 'int'>", wrongClass: "<class 'str'>" },
        { literal: '3.14', expectedClass: "<class 'float'>", wrongClass: "<class 'int'>" },
        { literal: '"Python"', expectedClass: "<class 'str'>", wrongClass: "<class 'bool'>" },
        { literal: 'True', expectedClass: "<class 'bool'>", wrongClass: "<class 'str'>" },
      ];
      return choices[crypto.randomInt(0, choices.length)];
    }
    default:
      return undefined;
  }
}

export function interpolateTemplate(
  text: string,
  params?: Record<string, string | number>
): string {
  if (!params) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{{${key}}}`
  );
}

export interface SelectQuestionsInput {
  category: QuizCategory;
  dayNumber?: number;
  difficulty?: Difficulty;
  count: number;
  recentlySeenQuestionIds?: Set<string>;
  mistakeQuestionIds?: string[];
  fixedQuestionIds?: string[];
}

export function isLessonQuestion(q: StoredQuestion) {
  return q.dayNumber > 9 || q.id.startsWith('pm-foundation-v1-');
}

export async function selectRandomizedQuestions(
  input: SelectQuestionsInput
): Promise<QuizAttemptQuestionRecord[]> {
  const selected = await selectRandomizedQuestionsWithPool(input);
  return selected.questions;
}

/** Read a topic-sized pool once and reuse that same snapshot for the public attempt payload. */
export async function selectRandomizedQuestionsWithPool(
  input: SelectQuestionsInput,
  knownPublishedDays?: readonly number[]
): Promise<{ questions: QuizAttemptQuestionRecord[]; questionMap: Map<string, StoredQuestion> }> {
  const repo = getRepository();
  const [publishedDays, allPublished] = await Promise.all([
    knownPublishedDays ?? repo.getPublishedNoteDays(),
    repo.getQuestions({
      publishedOnly: true,
      ...(input.category === 'topic' && input.dayNumber && !input.fixedQuestionIds
        ? { dayNumber: input.dayNumber }
        : {}),
    }),
  ]);
  const publishedDaySet = new Set(publishedDays);
  const publishedPool = allPublished.filter((q) =>
    publishedDaySet.has(q.dayNumber)
  );
  const questions = selectFromPublishedPool(input, publishedPool);
  const selectedIds = new Set(questions.map(q => q.questionId));
  return {
    questions,
    questionMap: new Map(publishedPool.filter(q => selectedIds.has(q.id)).map(q => [q.id, q])),
  };
}

function selectFromPublishedPool(
  input: SelectQuestionsInput,
  publishedPool: StoredQuestion[]
): QuizAttemptQuestionRecord[] {
  if (input.fixedQuestionIds) {
    const mapped = input.fixedQuestionIds
      .map((id) => publishedPool.find((q) => q.id === id))
      .filter((q): q is StoredQuestion => Boolean(q));

    const ordered = fisherYatesShuffle(mapped);
    return ordered.map((q, idx) => buildAttemptQuestionRecord(q, idx));
  }

  // Preserve historical IDs for retries, even when the lesson bank changes.
  if (input.category === 'retry_mistakes') {
    const ids = new Set(input.mistakeQuestionIds);
    return fisherYatesShuffle(publishedPool.filter(q => ids.has(q.id)))
      .slice(0, input.count).map(buildAttemptQuestionRecord);
  }

  const higherLevel = input.category === 'intermediate' || input.category === 'advanced' ||
    (input.category === 'mixed' && input.difficulty && input.difficulty !== 'beginner');
  let eligible = higherLevel ? publishedPool : publishedPool.filter(isLessonQuestion);

  if (input.category === 'topic') {
    eligible = eligible.filter(q => q.dayNumber === input.dayNumber);
  } else if (input.category === 'coding' || input.category === 'mock_coding') {
    eligible = eligible.filter(
      (q) =>
        q.questionType === 'write_program' ||
        q.questionType === 'complete_code'
    );
  } else if (input.category === 'beginner') {
    eligible = eligible.filter((q) => q.difficulty === 'beginner');
  } else if (input.category === 'intermediate') {
    eligible = eligible.filter((q) => q.difficulty === 'intermediate');
  } else if (input.category === 'advanced') {
    eligible = eligible.filter((q) => q.difficulty === 'advanced');
  }

  if (input.difficulty) {
    const diffFiltered = eligible.filter(
      (q) => q.difficulty === input.difficulty
    );
    if (diffFiltered.length > 0) {
      eligible = diffFiltered;
    }
  }

  // Reserve one exercise for each programming lesson, even on repeat attempts.
  const exercise = input.category === 'topic' && input.dayNumber &&
    input.dayNumber >= 3 && input.dayNumber <= 12
    ? eligible.find(q => q.questionType === 'write_program')
    : undefined;
  const recent = input.recentlySeenQuestionIds ?? new Set<string>();
  const fresh = fisherYatesShuffle(eligible.filter((q) => !recent.has(q.id)));
  const seen = fisherYatesShuffle(eligible.filter((q) => recent.has(q.id)));
  const candidates = [...fresh, ...seen];
  // Include at least two application questions in a full lesson quiz.
  const applied = input.category === 'topic' && input.count >= 10
    ? candidates.filter(q => q.id.startsWith('pm-foundation-v1-') && q.id.includes('-case')).slice(0, 2)
    : [];
  const orderedCandidates = [...(exercise ? [exercise] : []), ...applied, ...candidates];

  const chosen: StoredQuestion[] = [];
  const usedIds = new Set<string>();
  const usedConcepts = new Set<string>();

  for (const q of orderedCandidates) {
    if (chosen.length >= input.count) break;
    if (!usedIds.has(q.id) && !usedConcepts.has(q.conceptId)) {
      chosen.push(q);
      usedIds.add(q.id);
      usedConcepts.add(q.conceptId);
    }
  }

  for (const q of orderedCandidates) {
    if (chosen.length >= input.count) break;
    if (!usedIds.has(q.id)) {
      chosen.push(q);
      usedIds.add(q.id);
    }
  }

  return fisherYatesShuffle(chosen).map((q, idx) =>
    buildAttemptQuestionRecord(q, idx)
  );
}

function buildAttemptQuestionRecord(
  q: StoredQuestion,
  displayOrder: number
): QuizAttemptQuestionRecord {
  const optionOrder = q.options
    ? fisherYatesShuffle(q.options.map((o) => o.id))
    : [];
  return {
    attemptQuestionId: crypto.randomUUID(),
    questionId: q.id,
    version: q.version,
    displayOrder,
    optionOrder,
    generatedParams: generateParametersForQuestion(q),
  };
}

/**
 * Strips all answer keys, reference solutions, and hidden test cases.
 */
export function sanitizeAttemptQuestionFromMap(
  record: QuizAttemptQuestionRecord,
  questionMap: Map<string, StoredQuestion>
): PublicAttemptQuestion | null {
  const q = questionMap.get(record.questionId);
  if (!q) return null;

  const orderedOptions: QuestionOption[] | undefined = q.options
    ? record.optionOrder
        .map((optId) => q.options?.find((o) => o.id === optId))
        .filter((o): o is QuestionOption => Boolean(o))
        .map((o) => ({
          id: o.id,
          text: interpolateTemplate(o.text, record.generatedParams),
        }))
    : undefined;

  return {
    attemptQuestionId: record.attemptQuestionId,
    questionId: q.id,
    displayOrder: record.displayOrder,
    dayNumber: q.dayNumber,
    topicId: q.topicId,
    conceptId: q.conceptId,
    questionType: q.questionType,
    difficulty: q.difficulty,
    questionText: interpolateTemplate(q.questionText, record.generatedParams),
    codeSnippet: q.codeSnippet
      ? interpolateTemplate(q.codeSnippet, record.generatedParams)
      : undefined,
    starterCode: q.starterCode,
    immutablePrefix: q.immutablePrefix,
    options: orderedOptions,
    sampleTestCases: q.sampleTestCases?.map((tc) => ({
      id: tc.id,
      stdin: tc.stdin,
      expectedOutput: tc.expectedOutput,
      marksWeight: tc.marksWeight,
      normalizeWhitespace: tc.normalizeWhitespace,
    })),
    maxMarks: q.maxMarks,
    estimatedSeconds: q.estimatedSeconds,
    version: record.version,
  };
}
