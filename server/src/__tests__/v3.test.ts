import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { platformStore } from '../data/store.js';
import { getRepository } from '../repositories/index.js';
import {
  calculateBadgeTier,
  escapeCsvCell,
  renderCertificatePdfBuffer,
  renderCertificatePngBuffer,
  renderTranscriptPdfBuffer,
  sanitizeCertificateName,
} from '../services/certificateService.js';
import { COURSE_ID } from '../services/officialCourseService.js';

const app = createApp();

describe('Python Mama V3 — Super Admin, Official 100-Day Scoring, Grand Test & Certificates', () => {
  it('strictly restricts all /api/admin/* endpoints to super_admin role only', async () => {
    const anon = await request(app).get('/api/admin/session');
    expect(anon.status).toBe(401);

    const student = await request(app)
      .get('/api/admin/session')
      .set({ 'x-test-user-id': 'v3-stud', 'x-test-roles': 'student' });
    expect(student.status).toBe(403);

    const editor = await request(app)
      .get('/api/admin/session')
      .set({ 'x-test-user-id': 'v3-editor', 'x-test-roles': 'content_editor' });
    expect(editor.status).toBe(403);

    const superAdmin = await request(app)
      .get('/api/admin/session')
      .set({ 'x-test-user-id': 'v3-super', 'x-test-roles': 'super_admin' });
    expect(superAdmin.status).toBe(200);
    expect(superAdmin.body.authorized).toBe(true);
  });

  it('validates & sanitizes certificate names while preserving casing and Unicode', () => {
    expect(sanitizeCertificateName('<b>Kota Naveen</b>').sanitized).toBe('Kota Naveen');
    expect(sanitizeCertificateName('José María Núñez-O’Connor').valid).toBe(true);
    expect(sanitizeCertificateName('   ').valid).toBe(false);
    expect(sanitizeCertificateName('A').valid).toBe(false);
    expect(sanitizeCertificateName('alert(1);${bad}').valid).toBe(false);
  });

  it('protects CSV exports against spreadsheet formula injection', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+1234')).toBe(`"'+1234"`);
    expect(escapeCsvCell('Normal Name')).toBe(`"Normal Name"`);
  });

  it('calculates Bronze/Silver/Gold/Platinum badge tiers accurately out of 40', () => {
    expect(calculateBadgeTier(23, 40)).toBeNull();
    expect(calculateBadgeTier(24, 40)).toBe('bronze');
    expect(calculateBadgeTier(27, 40)).toBe('bronze');
    expect(calculateBadgeTier(28, 40)).toBe('silver');
    expect(calculateBadgeTier(31, 40)).toBe('silver');
    expect(calculateBadgeTier(32, 40)).toBe('gold');
    expect(calculateBadgeTier(35, 40)).toBe('gold');
    expect(calculateBadgeTier(36, 40)).toBe('platinum');
    expect(calculateBadgeTier(40, 40)).toBe('platinum');
  });

  it('enforces sequential Day 01->02 progression, failure retry without locking, and first-pass lock', async () => {
    const userId = 'v3-seq-student';
    const headers = {
      'x-test-user-id': userId,
      'x-test-roles': 'student',
      'x-test-user-name': 'Seq Learner',
    };

    // Day 02 official must be blocked before Day 01 passes
    const blockedDay2 = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 2, mode: 'official' });
    expect(blockedDay2.status).toBe(403);

    // Fail Day 01 official attempt (submit 0 answers) -> score 0/10, not locked
    const failStart = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 1, mode: 'official' });
    expect(failStart.status).toBe(201);
    expect(failStart.body.questions).toHaveLength(10);

    const failSubmit = await request(app)
      .post(`/api/quizzes/attempt/${failStart.body.attemptId}/submit`)
      .set(headers)
      .send({});
    expect(failSubmit.status).toBe(200);
    expect(failSubmit.body.officialOutcome.passed).toBe(false);
    expect(failSubmit.body.officialOutcome.officialScore).toBe(0);

    // Retry Day 01 official and answer 8/10 correctly -> passes >= 6/10 and locks score
    const passStart = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 1, mode: 'official' });
    expect(passStart.status).toBe(201);

    for (let i = 0; i < 8; i++) {
      const q = passStart.body.questions[i];
      const stored = platformStore.questions.find((x) => x.id === q.questionId)!;
      await request(app)
        .patch(`/api/quizzes/attempt/${passStart.body.attemptId}/answer`)
        .set(headers)
        .send({
          attemptQuestionId: q.attemptQuestionId,
          selectedOptionIds: stored.correctOptionIds,
          textAnswer: stored.acceptedTextAnswers?.[0],
        });
    }

    const passSubmit = await request(app)
      .post(`/api/quizzes/attempt/${passStart.body.attemptId}/submit`)
      .set(headers)
      .send({});
    expect(passSubmit.status).toBe(200);
    expect(passSubmit.body.officialOutcome.passed).toBe(true);
    expect(passSubmit.body.officialOutcome.officialScore).toBe(8);
    expect(passSubmit.body.officialOutcome.totalOfficialPoints).toBe(8);

    // Second official attempt on Day 01 is rejected (409 locked)
    const duplicateDay1 = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 1, mode: 'official' });
    expect(duplicateDay1.status).toBe(409);

    // Practice Mode on Day 01 remains allowed without altering official points
    const practiceDay1 = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 1, mode: 'practice' });
    expect(practiceDay1.status).toBe(201);

    // Day 02 official is now unlocked!
    const unlockedDay2 = await request(app)
      .post('/api/quizzes/start')
      .set(headers)
      .send({ category: 'topic', dayNumber: 2, mode: 'official' });
    expect(unlockedDay2.status).toBe(201);
  });

  it('locks Grand Test until 100 days & confirmed name, then issues verifiable cert, transcript, revoke & reissue', async () => {
    const repo = getRepository();
    const userId = 'v3-grad-student';
    const headers = {
      'x-test-user-id': userId,
      'x-test-roles': 'student',
      'x-test-user-name': 'Meera Krishnan',
    };
    const adminHeaders = {
      'x-test-user-id': 'v3-super-2',
      'x-test-roles': 'super_admin',
    };

    // Blocked initially
    const blockedGrand = await request(app)
      .post('/api/grand-test/start')
      .set(headers)
      .send({});
    expect(blockedGrand.status).toBe(403);

    // Confirm certificate name
    const confirmName = await request(app)
      .post('/api/course/certificate-name')
      .set(headers)
      .send({ certificateName: 'Meera Krishnan', confirmed: true });
    expect(confirmName.status).toBe(200);

    // Simulate all 100 official days passed cleanly (9/10 each = 900/1000)
    await repo.getOrCreateProfile(userId, 'Meera Krishnan');
    for (let day = 1; day <= 100; day++) {
      await repo.upsertNoteTopic({
        day,
        title: `Topic Day ${day}`,
        status: 'published',
      });
      await repo.lockOfficialDailyCompletion({
        userId,
        courseId: COURSE_ID,
        dayNumber: day,
        passingAttemptId: `att-${day}`,
        officialScore: 9,
      });
    }

    const startGrand = await request(app)
      .post('/api/grand-test/start')
      .set(headers)
      .send({});
    expect(startGrand.status).toBe(201);
    expect(startGrand.body.questions).toHaveLength(40);

    // Ensure Grand Test payload never leaks answer keys, hidden tests, or generatedParams
    for (const q of startGrand.body.questions) {
      expect(q.correctOptionIds).toBeUndefined();
      expect(q.acceptedTextAnswers).toBeUndefined();
      expect(q.referenceSolution).toBeUndefined();
      expect(q.hiddenTestCases).toBeUndefined();
      expect(q.lineOrderIds).toBeUndefined();
      expect(q.generatedParams).toBeUndefined();
    }

    // Another student cannot access this Grand Test attempt
    const otherGrandRead = await request(app)
      .get(`/api/grand-test/${startGrand.body.attemptId}`)
      .set({ 'x-test-user-id': 'other-student', 'x-test-roles': 'student' });
    expect(otherGrandRead.status).toBe(404);

    // Student cannot assign themselves super_admin privileges
    const escalateRes = await request(app)
      .patch(`/api/admin/students/${userId}/role`)
      .set(headers)
      .send({ role: 'super_admin' });
    expect(escalateRes.status).toBe(403);

    // Student correction request cannot spoof foreign issuanceId or self-approve status
    const spoofReq = await request(app)
      .post('/api/course/correction-requests')
      .set(headers)
      .send({
        requestedName: 'Meera Corrected',
        reason: 'Spelling fix request',
        status: 'approved',
        issuanceId: '00000000-0000-0000-0000-000000000999',
      });
    expect(spoofReq.status).toBe(201);
    expect(spoofReq.body.status).toBe('pending');
    expect(spoofReq.body.userId).toBe(userId);
    expect(spoofReq.body.issuanceId).toBeNull();

    const selfApprove = await request(app)
      .post(`/api/admin/correction-requests/${spoofReq.body.id}/review`)
      .set(headers)
      .send({ decision: 'approved', adminNotes: 'self approve attempt' });
    expect(selfApprove.status).toBe(403);

    // Answer 38/40 correctly -> >= 36 -> Platinum Tier
    const answersPayload: Record<string, Record<string, unknown>> = {};
    for (let i = 0; i < 38; i++) {
      const q = startGrand.body.questions[i];
      const stored = platformStore.questions.find((x) => x.id === q.questionId)!;
      answersPayload[q.attemptQuestionId] = {
        selectedOptionIds: stored.correctOptionIds,
        textAnswer: stored.acceptedTextAnswers?.[0],
        lineOrder: stored.lineOrderIds,
      };
    }

    const submitGrand = await request(app)
      .post(`/api/grand-test/${startGrand.body.attemptId}/submit`)
      .set(headers)
      .send({ answers: answersPayload });
    expect(submitGrand.status).toBe(200);
    expect(submitGrand.body.result.passed).toBe(true);
    expect(submitGrand.body.result.badgeTier).toBe('platinum');
    const code = submitGrand.body.issuedCertificate.certificateCode;
    expect(code).toMatch(/^PM-\d{4}-/);

    // Verify endpoint active -> admin reissue -> old superseded, new active -> admin revoke -> revoked
    const verifyActive = await request(app).get(`/api/v3/certificates/verify/${code}`);
    expect(verifyActive.status).toBe(200);
    expect(verifyActive.body.status).toBe('active');
    expect(verifyActive.body.badgeTier).toBe('platinum');

    const reissueRes = await request(app)
      .post(`/api/admin/certificates/${code}/reissue`)
      .set(adminHeaders)
      .send({ certificateName: 'Meera R. Krishnan' });
    expect(reissueRes.status).toBe(201);
    const newCode = reissueRes.body.certificateCode;

    const verifyOld = await request(app).get(`/api/v3/certificates/verify/${code}`);
    expect(verifyOld.body.status).toBe('superseded');

    const revokeRes = await request(app)
      .post(`/api/admin/certificates/${newCode}/revoke`)
      .set(adminHeaders)
      .send({ reason: 'Audit test revocation' });
    expect(revokeRes.status).toBe(200);

    const verifyRevoked = await request(app).get(`/api/v3/certificates/verify/${newCode}`);
    expect(verifyRevoked.body.status).toBe('revoked');

    // CSV export check
    const csvRes = await request(app)
      .get('/api/admin/export/certificates.csv')
      .set(adminHeaders);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Meera R. Krishnan');
  });

  it('renders high-res certificate PNG, PDF, and 100-day transcript PDF cleanly', async () => {
    const png = await renderCertificatePngBuffer({
      certificateName: 'Kota Naveen Kumar',
      badgeTier: 'gold',
      totalCoursePoints: 865,
      grandTestPercentage: 85,
      issuedAt: new Date().toISOString(),
      certificateCode: 'PM-2026-UNITTEST',
      verificationUrl: 'https://pythonmama.in/certificate/verify/PM-2026-UNITTEST',
    });
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

    const pdf = await renderCertificatePdfBuffer(png);
    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const transcriptPdf = await renderTranscriptPdfBuffer({
      certificateName: 'Kota Naveen Kumar',
      certificateCode: 'PM-2026-UNITTEST',
      badgeTier: 'gold',
      totalCoursePoints: 865,
      maxCoursePoints: 1000,
      grandTestScore: 34,
      grandTestMax: 40,
      grandTestPercentage: 85,
      issuedAt: new Date().toISOString(),
      verificationUrl: 'https://pythonmama.in/certificate/verify/PM-2026-UNITTEST',
      transcript: {
        dailyScores: Array.from({ length: 100 }, (_, i) => ({
          day: i + 1,
          topic: `Day ${i + 1}`,
          score: 9,
          maxScore: 10,
          lockedAt: new Date().toISOString(),
        })),
        sectionScores: [
          { section: 'Basics', correct: 9, total: 10, percentage: 90 },
          { section: 'Core', correct: 8, total: 10, percentage: 80 },
          { section: 'Problem Solving', correct: 9, total: 10, percentage: 90 },
          { section: 'Coding', correct: 8, total: 10, percentage: 80 },
        ],
      },
    });
    expect(transcriptPdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });
});
