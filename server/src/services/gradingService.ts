import { HttpError } from '../middleware/errorHandler.js';
import { getRepository } from '../repositories/index.js';
import { evaluateCodeAgainstTests } from '../grading/sandboxClient.js';
import { interpolateTemplate } from './randomizationEngine.js';
import type {
  QuestionReviewItem,
  QuizAttemptRecord,
  QuizResultSummary,
  StoredQuestion,
} from '../types/models.js';

function arraysEqualAsSets(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

export async function gradeQuizAttempt(
  attempt: QuizAttemptRecord,
  displayName?: string
): Promise<QuizResultSummary> {
  const repo = getRepository();
  const allQuestions = await repo.getQuestions({ questionIds: attempt.questions.map(q => q.questionId) });
  const questionMap = new Map<string, StoredQuestion>(
    allQuestions.map((q) => [q.id, q])
  );

  let correctCount = 0;
  let partialCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let attemptedQuestions = 0;
  let marksObtained = 0;
  let maxMarks = 0;

  const review: QuestionReviewItem[] = [];

  for (const aq of attempt.questions) {
    const q = questionMap.get(aq.questionId);
    if (!q) throw new HttpError(503, 'Question unavailable. Your attempt is still open. Retry submission later.');

    maxMarks += q.maxMarks;
    const saved = attempt.answers[aq.attemptQuestionId];

    const hasSelection = Boolean(saved?.selectedOptionIds?.length);
    const hasText = Boolean(saved?.textAnswer?.trim());
    const hasCode = Boolean(saved?.submittedCode?.trim());
    const hasOrder = Boolean(saved?.lineOrder?.length);
    const isAttempted = hasSelection || hasText || hasCode || hasOrder;

    let codingFeedback: string | undefined;
    let isCorrect = false;
    let isPartial = false;
    let marksAwarded = 0;

    if (!isAttempted) {
      unansweredCount++;
    } else {
      attemptedQuestions++;

      if (
        q.questionType === 'single_mcq' ||
        q.questionType === 'true_false' ||
        q.questionType === 'predict_output' ||
        q.questionType === 'find_error'
      ) {
        if (q.options && q.correctOptionIds) {
          isCorrect = arraysEqualAsSets(
            saved?.selectedOptionIds ?? [],
            q.correctOptionIds
          );
        } else if (q.acceptedTextAnswers && saved?.textAnswer) {
          const normalized = saved.textAnswer.trim();
          isCorrect = q.acceptedTextAnswers.some(
            (ans) => ans.trim() === normalized
          );
        }
        if (isCorrect) marksAwarded = q.maxMarks;
      } else if (q.questionType === 'multi_mcq') {
        isCorrect = arraysEqualAsSets(
          saved?.selectedOptionIds ?? [],
          q.correctOptionIds ?? []
        );
        if (isCorrect) marksAwarded = q.maxMarks;
      } else if (q.questionType === 'fill_blank') {
        const ans = (saved?.textAnswer ?? '').trim();
        isCorrect = (q.acceptedTextAnswers ?? []).some(
          (valid) => valid.trim() === ans
        );
        if (isCorrect) marksAwarded = q.maxMarks;
      } else if (q.questionType === 'rearrange_code') {
        const expected = q.lineOrderIds ?? [];
        const actual = saved?.lineOrder ?? [];
        isCorrect =
          expected.length > 0 &&
          expected.length === actual.length &&
          expected.every((id, idx) => id === actual[idx]);
        if (isCorrect) marksAwarded = q.maxMarks;
      } else if (
        q.questionType === 'write_program' ||
        q.questionType === 'complete_code'
      ) {
        const tests = [
          ...(q.sampleTestCases ?? []),
          ...(q.hiddenTestCases ?? []),
        ];
        if (!tests.length || !saved?.submittedCode) {
          throw new HttpError(503, 'Coding tests unavailable. Retry submission later.');
        }
        const evalResult = await evaluateCodeAgainstTests(
          saved.submittedCode,
          tests,
          q.immutablePrefix
        );
        // Never expose private test input, output or exception text.
        if (evalResult.status === 'Wrong Answer') {
          codingFeedback = 'Output mismatch. Check input lines, punctuation and number formatting.';
        } else if (evalResult.status === 'Evaluation Unavailable') {
          // Stop before any points, XP or final result can be persisted.
          throw new HttpError(503, 'Python grading is temporarily unavailable. Your saved answers are safe. Retry submission later.', 15);
        } else if (evalResult.status !== 'Accepted') {
          codingFeedback = evalResult.status + '. Check your program with the sample input.';
        }
        if (evalResult.status === 'Accepted') {
          isCorrect = true;
          marksAwarded = q.maxMarks;
        } else if (evalResult.passedTests > 0) {
          isPartial = true;
          marksAwarded = Number(
            (
              (evalResult.passedTests / evalResult.totalTests) *
              q.maxMarks
            ).toFixed(2)
          );
        }
      }

      if (isCorrect) correctCount++;
      else if (isPartial) partialCount++;
      else incorrectCount++;

      marksObtained += marksAwarded;
    }

    const renderedOptions = q.options
      ? aq.optionOrder
          .map((id) => q.options?.find((o) => o.id === id))
          .filter((o): o is { id: string; text: string } => Boolean(o))
          .map((o) => ({
            id: o.id,
            text: interpolateTemplate(o.text, aq.generatedParams),
          }))
      : undefined;

    review.push({
      codingFeedback,
      attemptQuestionId: aq.attemptQuestionId,
      questionId: q.id,
      dayNumber: q.dayNumber,
      topicId: q.topicId,
      conceptId: q.conceptId,
      questionType: q.questionType,
      questionText: interpolateTemplate(q.questionText, aq.generatedParams),
      codeSnippet: q.codeSnippet
        ? interpolateTemplate(q.codeSnippet, aq.generatedParams)
        : undefined,
      options: renderedOptions,
      studentAnswer: {
        selectedOptionIds: saved?.selectedOptionIds,
        textAnswer: saved?.textAnswer,
        submittedCode: saved?.submittedCode,
        lineOrder: saved?.lineOrder,
      },
      correctAnswer: {
        correctOptionIds: q.correctOptionIds,
        acceptedTextAnswers: q.acceptedTextAnswers,
        referenceSolution: q.referenceSolution,
        lineOrderIds: q.lineOrderIds,
      },
      isCorrect,
      isPartial,
      isAttempted,
      marksAwarded,
      maxMarks: q.maxMarks,
      explanationEnglish: interpolateTemplate(
        q.explanationEnglish,
        aq.generatedParams
      ),
      explanationTenglish: interpolateTemplate(
        q.explanationTenglish,
        aq.generatedParams
      ),
      wrongOptionExplanations: q.wrongOptionExplanations,
      exampleCode: q.exampleCode,
      expectedOutput: q.expectedOutput,
      commonMistakes: q.commonMistakes,
      relatedNoteDay: q.relatedNoteDay,
      relatedVideoUrl: q.relatedVideoUrl,
    });
  }

  const submittedAt = new Date().toISOString();
  const timeTakenSeconds = Math.max(
    0,
    Math.round(
      (new Date(submittedAt).getTime() -
        new Date(attempt.startedAt).getTime()) /
        1000
    )
  );

  const percentage =
    maxMarks > 0 ? Number(((marksObtained / maxMarks) * 100).toFixed(2)) : 0;
  const accuracy =
    attemptedQuestions > 0
      ? Number(((correctCount / attemptedQuestions) * 100).toFixed(2))
      : 0;

  return {
    attemptId: attempt.id,
    userId: attempt.userId,
    displayName,
    quizTitle: attempt.title,
    category: attempt.category,
    totalQuestions: attempt.questions.length,
    attemptedQuestions,
    correctCount,
    partialCount,
    incorrectCount,
    unansweredCount,
    marksObtained: Number(marksObtained.toFixed(2)),
    maxMarks,
    percentage,
    accuracy,
    timeTakenSeconds,
    xpEarned: 0,
    newBadges: [],
    isVerified: Boolean(attempt.userId) && attempt.mode !== 'practice',
    submittedAt,
    review,
  };
}
