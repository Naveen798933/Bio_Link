import { day01Questions } from './day01.js';
import { day02Questions } from './day02.js';
import { day03Questions } from './day03.js';
import { day04Questions } from './day04.js';
import { day05Questions } from './day05.js';
import { day06Questions } from './day06.js';
import { day07Questions } from './day07.js';
import { day08DraftQuestions } from './day08Draft.js';
import { day21Questions, day22Questions, day23Questions } from './day21to23.js';
import type { StoredQuestion } from '../../types/models.js';

export const initialQuestionBank: StoredQuestion[] = [
  ...day01Questions,
  ...day02Questions,
  ...day03Questions,
  ...day04Questions,
  ...day05Questions,
  ...day06Questions,
  ...day07Questions,
  ...day08DraftQuestions,
  ...day21Questions,
  ...day22Questions,
  ...day23Questions,
];
