import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { platformStore } from '../data/store.js';

const app = createApp();

describe('Python Mama API — Integration, Randomization, Gamification & Security', () => {
  it('enforces Day 01-07 published curriculum and rejects unpublished Day 08/09 quizzes', async () => {
    const catalog = await request(app).get('/api/quizzes');
    expect(catalog.status).toBe(200);
    expect(catalog.body.totalPublishedQuestions).toBeGreaterThanOrEqual(210);

    const day8Attempt = await request(app)
      .post('/api/quizzes/start')
      .send({ category: 'topic', dayNumber: 8 });
    expect(day8Attempt.status).toBe(400);

    const day9Attempt = await request(app)
      .post('/api/quizzes/start')
      .send({ category: 'topic', dayNumber: 9 });
    expect(day9Attempt.status).toBe(400);
  });

  it('starts a randomized quiz without leaking answer keys or hidden tests and restores cleanly', async () => {
    const startRes = await request(app)
      .post('/api/quizzes/start')
      .send({
        category: 'topic',
        dayNumber: 1,
        questionCount: 10,
        guestSessionId: 'guest-test-1234',
      });

    expect(startRes.status).toBe(201);
    expect(startRes.body.questions).toHaveLength(10);

    // Ensure no duplicates and no answer keys leaked
    const ids = new Set<string>();
    for (const q of startRes.body.questions) {
      expect(ids.has(q.questionId)).toBe(false);
      ids.add(q.questionId);
      expect(q.correctOptionIds).toBeUndefined();
      expect(q.acceptedTextAnswers).toBeUndefined();
      expect(q.referenceSolution).toBeUndefined();
    }

    // Wrong guestSessionId must be blocked
    const forbidden = await request(app).get(
      `/api/quizzes/attempt/${startRes.body.attemptId}?guestSessionId=wrong-guest`
    );
    expect(forbidden.status).toBe(403);

    // Save an answer and verify restoration after simulated page refresh
    const firstQ = startRes.body.questions[0];
    const saveRes = await request(app)
      .patch(`/api/quizzes/attempt/${startRes.body.attemptId}/answer`)
      .send({
        attemptQuestionId: firstQ.attemptQuestionId,
        selectedOptionIds: firstQ.options ? [firstQ.options[0].id] : undefined,
        textAnswer: firstQ.options ? undefined : 'this',
        guestSessionId: 'guest-test-1234',
      });
    expect(saveRes.status).toBe(200);

    const restoreRes = await request(app).get(
      `/api/quizzes/attempt/${startRes.body.attemptId}?guestSessionId=guest-test-1234`
    );
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.questions.map((q: { questionId: string }) => q.questionId)).toEqual(
      startRes.body.questions.map((q: { questionId: string }) => q.questionId)
    );
    expect(restoreRes.body.savedAnswers[firstQ.attemptQuestionId]).toBeDefined();
  });

  it('computes accurate grades, idempotent XP, and prevents double-submit XP farming', async () => {
    const headers = {
      'x-test-user-id': 'student-xp-test-1',
      'x-test-roles': 'student',
      'x-test-user-name': 'Aarav',
    };

    const startRes = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 1, questionCount: 5 });
    expect(startRes.status).toBe(201);

    // Answer all 5 with known correct answers from store to verify 100% grading
    for (const q of startRes.body.questions) {
      const stored = platformStore.questions.find((item) => item.id === q.questionId)!;
      await request(app)
        .patch(`/api/quizzes/attempt/${startRes.body.attemptId}/answer`)
        .set(headers)
        .send({
          attemptQuestionId: q.attemptQuestionId,
          selectedOptionIds: stored.correctOptionIds,
          textAnswer: stored.acceptedTextAnswers?.[0],
        });
    }

    const submit1 = await request(app)
      .post(`/api/quizzes/attempt/${startRes.body.attemptId}/submit`)
      .set(headers)
      .send({});
    expect(submit1.status).toBe(200);
    expect(submit1.body.percentage).toBe(100);
    expect(submit1.body.accuracy).toBe(100);
    expect(submit1.body.xpEarned).toBeGreaterThan(0);
    expect(submit1.body.review[0].explanationEnglish).toBeTruthy();
    expect(submit1.body.review[0].explanationTenglish).toBeTruthy();

    const xpAfterFirst = platformStore.getOrCreateProfile('student-xp-test-1').totalXp;

    // Resubmitting must NOT award duplicate XP
    const submit2 = await request(app)
      .post(`/api/quizzes/attempt/${startRes.body.attemptId}/submit`)
      .set(headers)
      .send({});
    expect(submit2.status).toBe(200);
    expect(platformStore.getOrCreateProfile('student-xp-test-1').totalXp).toBe(
      xpAfterFirst
    );
  });

  it('handles 0 attempted questions without NaN accuracy and returns 503 when Python sandbox is unconfigured', async () => {
    const startRes = await request(app)
      .post('/api/quizzes/start')
      .send({ category: 'topic', dayNumber: 3, questionCount: 4, guestSessionId: 'guest-zero' });
    const submitRes = await request(app)
      .post(`/api/quizzes/attempt/${startRes.body.attemptId}/submit`)
      .send({ guestSessionId: 'guest-zero' });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.accuracy).toBe(0);
    expect(submitRes.body.percentage).toBe(0);

    const codeRes = await request(app).post('/api/code/submit').send({
      questionId: 'q-d03-08',
      sourceCode: 'print("Hello, World!")',
    });
    expect(codeRes.status).toBe(503);
    expect(codeRes.body.status).toBe('Evaluation Unavailable');
  });

  it('enforces RBAC on admin endpoints and logs admin actions', async () => {
    const anonRes = await request(app).get('/api/admin/overview');
    expect(anonRes.status).toBe(401);

    const studentRes = await request(app)
      .get('/api/admin/overview')
      .set({ 'x-test-user-id': 'stud-1', 'x-test-roles': 'student' });
    expect(studentRes.status).toBe(403);

    const plainAdminRes = await request(app)
      .get('/api/admin/overview')
      .set({ 'x-test-user-id': 'admin-plain', 'x-test-roles': 'admin' });
    expect(plainAdminRes.status).toBe(403);

    const adminHeaders = {
      'x-test-user-id': 'admin-1',
      'x-test-roles': 'super_admin',
    };
    const pubRes = await request(app)
      .patch('/api/admin/notes/8/publish')
      .set(adminHeaders)
      .send({ publish: true });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.published).toBe(true);

    // Restore Day 08 unpublished state
    await request(app)
      .patch('/api/admin/notes/8/publish')
      .set(adminHeaders)
      .send({ publish: false });

    const logs = await request(app)
      .get('/api/admin/audit-logs')
      .set(adminHeaders);
    expect(logs.status).toBe(200);
    expect(logs.body.logs.length).toBeGreaterThanOrEqual(2);

    // Ensure publishable / secret API keys are NEVER accepted as user Bearer JWTs
    const keyAsJwt = await request(app)
      .get('/api/student/dashboard')
      .set({ Authorization: 'Bearer sb_publishable_fake_key_check' });
    expect(keyAsJwt.status).toBe(401);

    const secretAsJwt = await request(app)
      .get('/api/admin/overview')
      .set({ Authorization: 'Bearer sb_secret_fake_key_check' });
    expect(secretAsJwt.status).toBe(401);
  });

  it('supports friend challenges and enforces certificate eligibility', async () => {
    const studentHeaders = {
      'x-test-user-id': 'cert-student-1',
      'x-test-roles': 'student',
      'x-test-user-name': 'Priya',
    };

    const challengeRes = await request(app)
      .post('/api/challenges/friend')
      .set(studentHeaders)
      .send({ topicDay: 1, difficulty: 'beginner', questionCount: 5 });
    expect(challengeRes.status).toBe(201);
    expect(challengeRes.body.token).toBeTruthy();

    const failCert = await request(app)
      .post('/api/certificates/claim')
      .set(studentHeaders)
      .send({ definitionId: 'python-fundamentals', recipientName: 'Priya' });
    expect(failCert.status).toBe(403);
  });
});
