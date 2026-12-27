import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { getRepository } from '../repositories/index.js';

describe('Quiz query performance', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts a topic quiz from one day-sized pool, and resumes using only its IDs', async () => {
    const app = createApp();
    const repo = getRepository();
    const questionsSpy = vi.spyOn(repo, 'getQuestions');
    const daysSpy = vi.spyOn(repo, 'getPublishedNoteDays');
    const guestSessionId = 'bdea858d-9ff7-457b-8b3a-b160ae7ea123';
    const started = await request(app).post('/api/quizzes/start').send({
      category: 'topic', dayNumber: 3, mode: 'practice', guestSessionId,
    });
    expect(started.status).toBe(201);
    expect(started.body.questions.length).toBeGreaterThan(0);
    expect(started.body.questions.every((q: { dayNumber: number }) => q.dayNumber === 3)).toBe(true);
    expect(questionsSpy).toHaveBeenCalledTimes(1);
    expect(questionsSpy).toHaveBeenCalledWith({ publishedOnly: true, dayNumber: 3 });
    expect(daysSpy).toHaveBeenCalledTimes(1);
    questionsSpy.mockClear();
    const resumed = await request(app).get('/api/quizzes/attempt/' + started.body.attemptId)
      .query({ guestSessionId: started.body.guestSessionId });
    expect(resumed.status).toBe(200);
    expect(resumed.body.questions).toEqual(started.body.questions);
    expect(questionsSpy).toHaveBeenCalledTimes(1);
    expect(questionsSpy).toHaveBeenCalledWith({
      questionIds: started.body.questions.map((q: { questionId: string }) => q.questionId),
    });
  });
});
