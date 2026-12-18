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

// Curated against the first three lessons. Keep the full bank for other modes and past attempts.
const lessonQuestions: Record<number, readonly number[]> = {
  1: [1, 2, 3, 4, 6, 7, 8, 9, 10, 14, 16, 20, 23],
  2: [1, 2, 3, 4, 6, 9, 10, 11, 12, 15, 16, 17, 22, 28, 29],
  3: [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 16, 18, 26],
};

export async function selectRandomizedQuestions(
  input: SelectQuestionsInput
): Promise<QuizAttemptQuestionRecord[]> {
  const repo = getRepository();
  const [publishedDays, allPublished] = await Promise.all([
    repo.getPublishedNoteDays(),
    repo.getQuestions({ publishedOnly: true }),
  ]);
  const publishedDaySet = new Set(publishedDays);
  const publishedPool = allPublished.filter((q) =>
    publishedDaySet.has(q.dayNumber)
  );

  if (input.fixedQuestionIds && input.fixedQuestionIds.length > 0) {
    const mapped = input.fixedQuestionIds
      .map((id) => publishedPool.find((q) => q.id === id))
      .filter((q): q is StoredQuestion => Boolean(q));

    const ordered = fisherYatesShuffle(mapped);
    return ordered.map((q, idx) => buildAttemptQuestionRecord(q, idx));
  }

  let eligible = publishedPool;

  if (input.category === 'topic' && input.dayNumber) {
    const day = input.dayNumber;
    const lesson = lessonQuestions[day];
    eligible = eligible.filter((q) => {
      if (q.dayNumber !== day) return false;
      if (!lesson) return true;
      if (day < 3 && (q.codeSnippet || q.starterCode ||
        !['single_mcq', 'multi_mcq', 'true_false'].includes(q.questionType))) return false;
      return lesson.some((n) => q.id === `q-d0${day}-${String(n).padStart(2, '0')}`);
    });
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
  } else if (
    input.category === 'retry_mistakes' &&
    input.mistakeQuestionIds?.length
  ) {
    const mistakeSet = new Set(input.mistakeQuestionIds);
    const exactMistakes = eligible.filter((q) => mistakeSet.has(q.id));
    const mistakeConcepts = new Set(exactMistakes.map((q) => q.conceptId));
    const conceptVariants = eligible.filter(
      (q) => !mistakeSet.has(q.id) && mistakeConcepts.has(q.conceptId)
    );
    eligible = [...exactMistakes, ...conceptVariants];
  }

  if (input.difficulty) {
    const diffFiltered = eligible.filter(
      (q) => q.difficulty === input.difficulty
    );
    if (diffFiltered.length > 0) {
      eligible = diffFiltered;
    }
  }

  // Include the first print exercise even when it was seen recently.
  const hello = input.category === 'topic' && input.dayNumber === 3
    ? eligible.find((q) => q.id === 'q-d03-08')
    : undefined;
  const recent = input.recentlySeenQuestionIds ?? new Set<string>();
  const fresh = fisherYatesShuffle(eligible.filter((q) => !recent.has(q.id)));
  const seen = fisherYatesShuffle(eligible.filter((q) => recent.has(q.id)));
  const orderedCandidates = hello ? [hello, ...fresh, ...seen] : [...fresh, ...seen];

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
