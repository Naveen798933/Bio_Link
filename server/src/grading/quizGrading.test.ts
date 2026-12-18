import { expect, it, vi } from 'vitest';
import { day07Questions } from '../data/questions/day07.js';
import { gradeQuizAttempt } from '../services/gradingService.js';
import type { QuizAttemptRecord } from '../types/models.js';
import { evaluateCodeAgainstTests } from './sandboxClient.js';

vi.mock('../repositories/index.js', () => ({
  getRepository: () => ({ getQuestions: async () => day07Questions }),
}));
vi.mock('../services/randomizationEngine.js', () => ({ interpolateTemplate: (s: string) => s }));
vi.mock('./sandboxClient.js', () => ({ evaluateCodeAgainstTests: vi.fn() }));

const now = new Date().toISOString();
const attempt: QuizAttemptRecord = {
  id:'a', userId:null, guestSessionId:'test', title:'Quiz', category:'coding',
  mode:'practice', status:'in_progress', startedAt:now, expiresAt:null, submittedAt:null,
  tabSwitchCount:0, questions:[{attemptQuestionId:'q',questionId:'q-d07-06',version:1,displayOrder:1,optionOrder:[]}],
  answers:{q:{attemptQuestionId:'q',submittedCode:'print(15)',updatedAt:now,markedForReview:false}},
};
it.each([0,1])('does not grade an outage after %i tests passed', async passedTests => {
  vi.mocked(evaluateCodeAgainstTests).mockResolvedValueOnce({
    status:'Evaluation Unavailable', passedTests, totalTests:2, stdout:'', stderr:'', executionTimeMs:1,
  });
  await expect(gradeQuizAttempt(attempt)).rejects.toMatchObject({status:503});
});
it('still grants partial credit for an actual mismatch', async () => {
  vi.mocked(evaluateCodeAgainstTests).mockResolvedValueOnce({
    status:'Wrong Answer', passedTests:1, totalTests:2, stdout:'', stderr:'', executionTimeMs:1,
  });
  expect(await gradeQuizAttempt(attempt)).toMatchObject({partialCount:1,incorrectCount:0,marksObtained:2});
});
