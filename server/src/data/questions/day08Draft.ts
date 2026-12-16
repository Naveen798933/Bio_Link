import { makeQuestion, mcqOptions } from './helpers.js';
import type { StoredQuestion } from '../../types/models.js';

/**
 * Day 08 — Comments & Indentation remains DRAFT/UNPUBLISHED until approved.
 * Never returned in public official quizzes.
 */
export const day08DraftQuestions: StoredQuestion[] = [
  makeQuestion({
    id: 'q-d08-draft-01',
    dayNumber: 8,
    conceptId: 'd08-single-comment',
    questionType: 'single_mcq',
    difficulty: 'beginner',
    questionText: 'Which symbol starts a single-line comment in Python?',
    options: mcqOptions('//', '#', '/*', '--'),
    correctOptionIds: ['b'],
    explanationEnglish: 'Python single-line comments start with `#`.',
    explanationTenglish: 'Python lo single-line comment `#` tho start avthundi mama.',
    publicationStatus: 'draft',
  }),
];
