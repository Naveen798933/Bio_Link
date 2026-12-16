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
import {
  buildCertificateIssuedEmailHtml,
  wrapBrandedEmailHtml,
} from '../services/emailService.js';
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
  }, 15000);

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

  it('keeps student certificates locked by default, enforces RBAC, supports Super Admin manual override & preserves genuine scores', async () => {
    const repo = getRepository();
    const targetUserId = 'v3-override-student-1';
    const otherUserId = 'v3-override-student-2';
    const adminUserId = 'v3-super-admin-override';
    const studentHeaders = { 'x-test-user-id': targetUserId, 'x-test-roles': 'student' };
    const otherHeaders = { 'x-test-user-id': otherUserId, 'x-test-roles': 'student' };
    const adminHeaders = { 'x-test-user-id': adminUserId, 'x-test-roles': 'super_admin' };

    const prof1 = await repo.getOrCreateProfile(targetUserId, 'Priya Nair', ['student']);
    await repo.updateCertificateName(targetUserId, 'Priya K. Nair');
    prof1.displayName = 'Priya Nair';
    prof1.totalXp = 45;
    prof1.currentStreak = 2;
    await repo.getOrCreateProfile(otherUserId, 'Other Student', ['student']);

    // Give student 1 genuine Day 1 completion (7/10) — manual override must NEVER inflate this or leaderboard
    await repo.lockOfficialDailyCompletion({
      userId: targetUserId,
      courseId: COURSE_ID,
      dayNumber: 1,
      officialScore: 7,
      passingAttemptId: 'genuine-attempt-day1',
    });

    // 1. New student certificate is locked by default with exact message
    const lockedWallet = await request(app).get('/api/v3/certificates/me').set(studentHeaders);
    expect(lockedWallet.status).toBe(200);
    expect(lockedWallet.body.activeCertificate).toBeNull();
    expect(lockedWallet.body.shouldTriggerReveal).toBe(false);
    expect(lockedWallet.body.lockedMessage).toBe(
      'Complete the 100 Days of Python Challenge and pass the Grand Test to unlock your certificate.'
    );

    // 2. Unauthorized student cannot search students or manually issue certificates
    const studentLookupDenied = await request(app)
      .get('/api/admin/students/lookup?q=priya')
      .set(studentHeaders);
    expect(studentLookupDenied.status).toBe(403);

    const studentIssueDenied = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(studentHeaders)
      .send({
        userId: targetUserId,
        badgeTier: 'gold',
        awardedPoints: 850,
        internalAdminReason: 'Unauthorized attempt',
      });
    expect(studentIssueDenied.status).toBe(403);

    // 3. Super admin searches student by UUID, email, full name & certificate name
    for (const q of [targetUserId, `${targetUserId}@test.local`, 'Priya Nair', 'Priya K. Nair']) {
      const lookupRes = await request(app)
        .get(`/api/admin/students/lookup?q=${encodeURIComponent(q)}`)
        .set(adminHeaders);
      expect(lookupRes.status).toBe(200);
      expect(lookupRes.body.students.some((s: { id: string }) => s.id === targetUserId)).toBe(true);
    }

    // 4. Super admin previews manual special award PNG
    const previewRes = await request(app)
      .post('/api/admin/certificates/manual-preview')
      .set(adminHeaders)
      .send({
        certificateName: 'Priya K. Nair',
        badgeTier: 'gold',
        awardedPoints: 850,
        assessmentApplicable: false,
      });
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers['content-type']).toContain('image/png');

    // 5. Super admin issues special award before 100-day completion
    const issueRes = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(adminHeaders)
      .send({
        userId: targetUserId,
        certificateName: 'Priya K. Nair',
        awardTitle: 'Python Mama Excellence Special Award',
        badgeTier: 'gold',
        awardedPoints: 850,
        assessmentApplicable: false,
        internalAdminReason: 'Outstanding mentorship & project showcase contribution',
        mode: 'issue',
        sendEmail: true,
        recipientEmail: 'priya.override@pythonmama.in',
      });
    expect(issueRes.status).toBe(201);
    const certCode: string = issueRes.body.issuance.certificateCode;
    expect(certCode).toMatch(/^PM-\d{4}-/);
    expect(issueRes.body.issuance.issuanceType).toBe('admin_special_award');
    expect(issueRes.body.issuance.assessmentApplicable).toBe(false);
    expect(issueRes.body.emailDelivery).toBeDefined();
    expect(issueRes.body.emailDelivery.recipientEmail).toBe('priya.override@pythonmama.in');

    // 5b. Mobile retry / double-tap with identical clientRequestId returns cleanly without duplicate issuance
    const clientReqId = 'mobile-doubletap-req-123456';
    const firstTap = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(adminHeaders)
      .send({
        userId: targetUserId,
        certificateName: 'Priya K. Nair',
        awardTitle: 'Python Mama Excellence Special Award',
        badgeTier: 'platinum',
        awardedPoints: 920,
        assessmentApplicable: true,
        manualAssessmentMarks: 88,
        manualAssessmentMax: 100,
        internalAdminReason: 'Verified hackathon winner marks out of 100',
        mode: 'reissue',
        sendEmail: true,
        recipientEmail: 'priya.override@pythonmama.in',
        clientRequestId: clientReqId,
      });
    expect(firstTap.status).toBe(201);
    expect(firstTap.body.issuance.grandTestScore).toBe(88);
    expect(firstTap.body.issuance.grandTestPercentage).toBe(88);

    const retryTap = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(adminHeaders)
      .send({
        userId: targetUserId,
        certificateName: 'Priya K. Nair',
        awardTitle: 'Python Mama Excellence Special Award',
        badgeTier: 'platinum',
        awardedPoints: 920,
        assessmentApplicable: true,
        manualAssessmentMarks: 88,
        manualAssessmentMax: 100,
        internalAdminReason: 'Verified hackathon winner marks out of 100',
        mode: 'reissue',
        sendEmail: true,
        recipientEmail: 'priya.override@pythonmama.in',
        clientRequestId: clientReqId,
      });
    expect(retryTap.status).toBe(200);
    expect(retryTap.body.issuance.certificateCode).toBe(firstTap.body.issuance.certificateCode);
    const activeCodeNow: string = firstTap.body.issuance.certificateCode;

    // 5c. Validation failure returns descriptive Zod field message
    const invalidMarksRes = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(adminHeaders)
      .send({
        userId: targetUserId,
        badgeTier: 'gold',
        awardedPoints: 800,
        assessmentApplicable: true,
        manualAssessmentMarks: 55,
        manualAssessmentMax: 40,
        internalAdminReason: 'Testing bounds check',
        mode: 'reissue',
      });
    expect(invalidMarksRes.status).toBe(400);
    expect(invalidMarksRes.body.error).toContain('manualAssessmentMarks');

    // 6. Duplicate active issuance in mode='issue' is rejected with 409 (prevents duplicate certs & emails)
    const dupRes = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(adminHeaders)
      .send({
        userId: targetUserId,
        certificateName: 'Priya K. Nair',
        badgeTier: 'gold',
        awardedPoints: 850,
        assessmentApplicable: false,
        internalAdminReason: 'Duplicate check',
        mode: 'issue',
      });
    expect(dupRes.status).toBe(409);

    // 7. Genuine progress, XP, streaks, Grand Test results & leaderboard are NOT inflated!
    const profileAfter = platformStore.profiles.get(targetUserId);
    expect(profileAfter?.totalXp).toBe(45);
    expect(profileAfter?.currentStreak).toBe(2);
    const completionsAfter = await repo.getOfficialCompletions(targetUserId, COURSE_ID);
    expect(completionsAfter).toHaveLength(1);
    expect(completionsAfter[0].officialScore).toBe(7);
    const grandAfter = await repo.getGrandTestResults(targetUserId, COURSE_ID);
    expect(grandAfter).toHaveLength(0);
    const leaderboardRes = await request(app)
      .get('/api/v3/leaderboard/official')
      .set(studentHeaders);
    expect(leaderboardRes.status).toBe(200);
    const entry = leaderboardRes.body.entries.find(
      (r: { displayName: string }) => r.displayName === 'Priya K. Nair'
    );
    expect(entry?.totalOfficialPoints).toBe(7);
    expect(entry?.completedDays).toBe(1);

    // 8. Student Certificate Wallet unlocks award + shouldTriggerReveal flips false once marked seen
    const unlockedWallet = await request(app).get('/api/v3/certificates/me').set(studentHeaders);
    expect(unlockedWallet.status).toBe(200);
    expect(unlockedWallet.body.activeCertificate?.certificateCode).toBe(activeCodeNow);
    expect(unlockedWallet.body.activeCertificate?.issuanceType).toBe('admin_special_award');
    expect(unlockedWallet.body.shouldTriggerReveal).toBe(true);
    // Confidential internal reason must NEVER appear in student wallet payload
    expect(JSON.stringify(unlockedWallet.body)).not.toContain('Outstanding mentorship');

    const markSeen = await request(app)
      .post(`/api/v3/certificates/${activeCodeNow}/mark-reveal-seen`)
      .set(studentHeaders);
    expect(markSeen.status).toBe(200);
    expect(markSeen.body.revealSeenAt).toBeTruthy();

    const walletAfterSeen = await request(app).get('/api/v3/certificates/me').set(studentHeaders);
    expect(walletAfterSeen.body.shouldTriggerReveal).toBe(false);

    // 9. Authorized owner can download PNG/PDF/Transcript; other student gets 403
    const [pngRes, pdfRes, txRes, otherPdfRes] = await Promise.all([
      request(app).get(`/api/v3/certificates/${activeCodeNow}/png`).set(studentHeaders),
      request(app).get(`/api/v3/certificates/${activeCodeNow}/pdf`).set(studentHeaders),
      request(app).get(`/api/v3/certificates/${activeCodeNow}/transcript`).set(studentHeaders),
      request(app).get(`/api/v3/certificates/${activeCodeNow}/pdf`).set(otherHeaders),
    ]);
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers['content-type']).toContain('image/png');
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(txRes.status).toBe(200);
    expect(txRes.headers['content-type']).toContain('application/pdf');
    expect(otherPdfRes.status).toBe(403);

    // 10. Public QR verification reveals classification & hides private admin notes
    const publicVerify = await request(app).get(`/api/v3/certificates/verify/${activeCodeNow}`);
    expect(publicVerify.status).toBe(200);
    expect(publicVerify.body.issuanceType).toBe('admin_special_award');
    expect(publicVerify.body.assessmentApplicable).toBe(true);
    expect(publicVerify.body.status).toBe('active');
    expect(publicVerify.body.classificationLabel).toContain('Special Recognition');
    expect(JSON.stringify(publicVerify.body)).not.toContain('Outstanding mentorship');
    expect(JSON.stringify(publicVerify.body)).not.toContain(adminUserId);

    // 11. Email outbox created once & deduplicated on matching idempotencyKey
    const outboxBefore = await repo.listEmailOutbox();
    const matchingEmails = outboxBefore.filter((e) =>
      e.idempotencyKey?.startsWith(`cert_issue:${activeCodeNow}:`)
    );
    expect(matchingEmails).toHaveLength(1);
    await repo.createEmailOutbox({
      userId: targetUserId,
      recipientEmail: 'priya.override@pythonmama.in',
      templateId: 'certificate_issued',
      subject: 'Duplicate test',
      payload: {},
      providerMessageId: null,
      lastError: null,
      status: 'queued',
      idempotencyKey: matchingEmails[0].idempotencyKey,
    });
    const outboxAfter = await repo.listEmailOutbox();
    expect(
      outboxAfter.filter((e) => e.idempotencyKey === matchingEmails[0].idempotencyKey)
    ).toHaveLength(1);

    // 12. Super admin revokes the override certificate & public verification updates cleanly
    const revokeRes = await request(app)
      .post(`/api/admin/certificates/${activeCodeNow}/revoke`)
      .set(adminHeaders)
      .send({ reason: 'Administrative revocation check' });
    expect(revokeRes.status).toBe(200);

    const verifyAfterRevoke = await request(app).get(`/api/v3/certificates/verify/${activeCodeNow}`);
    expect(verifyAfterRevoke.status).toBe(200);
    expect(verifyAfterRevoke.body.status).toBe('revoked');

    // Also confirm initial certCode was marked superseded cleanly by the reissue
    const verifySuperseded = await request(app).get(`/api/v3/certificates/verify/${certCode}`);
    expect(verifySuperseded.body.status).toBe('superseded');

    // Audit log recorded for super_admin only
    const lookupPostRevoke = await request(app)
      .get(`/api/admin/students/lookup?q=${targetUserId}`)
      .set(adminHeaders);
    const targetEntry = lookupPostRevoke.body.students.find(
      (s: { id: string }) => s.id === targetUserId
    );
    expect(targetEntry.overrideAudits.length).toBeGreaterThanOrEqual(2);
  }, 15000);

  it('audits & enforces certificate email diagnostics, Resend Certificate Email retry, duplicate guard, and delivery webhook status tracking', async () => {
    const repo = getRepository();
    const adminHeaders = { 'x-test-user-id': 'v3-email-admin', 'x-test-roles': 'super_admin' };
    const studentId = 'v3-email-student-1';

    await repo.getOrCreateProfile(studentId, 'Rohan Verma', ['student']);
    await repo.updateCertificateName(studentId, 'Rohan Verma');

    const issueRes = await request(app)
      .post('/api/admin/certificates/manual-issue')
      .set(adminHeaders)
      .send({
        userId: studentId,
        certificateName: 'Rohan Verma',
        badgeTier: 'silver',
        awardedPoints: 720,
        assessmentApplicable: false,
        internalAdminReason: 'Testing email retry workflow',
        mode: 'issue',
        sendEmail: true,
        recipientEmail: 'rohan@example.com',
      });
    expect(issueRes.status).toBe(201);
    const code: string = issueRes.body.issuance.certificateCode;
    const originalCertId: string = issueRes.body.issuance.id;

    // 1. Config status endpoint returns non-secret diagnostics
    const cfgRes = await request(app)
      .get('/api/admin/emails/config-status')
      .set(adminHeaders);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body).toHaveProperty('emailEnabled');
    expect(cfgRes.body).toHaveProperty('emailFrom');
    expect(cfgRes.body).toHaveProperty('diagnosis');

    // 2. Resend Certificate Email retries delivery WITHOUT issuing a new certificate
    const certsBefore = await repo.listV3Certificates({ userId: studentId });
    expect(certsBefore).toHaveLength(1);

    const resendRes = await request(app)
      .post(`/api/admin/certificates/${code}/resend-email`)
      .set(adminHeaders)
      .send({ recipientEmail: 'rohan@example.com', force: false });
    expect(resendRes.status).toBe(200);
    expect(resendRes.body.certificateCode).toBe(code);
    expect(resendRes.body.duplicatePrevented).toBe(false);
    expect(resendRes.body.outbox.attempts).toBeGreaterThanOrEqual(2);

    const certsAfter = await repo.listV3Certificates({ userId: studentId });
    expect(certsAfter).toHaveLength(1);
    expect(certsAfter[0].id).toBe(originalCertId);

    // 3. Outbox & delivery logs reflect attempts & provider response
    const outboxListRes = await request(app)
      .get('/api/admin/emails/outbox')
      .set(adminHeaders);
    expect(outboxListRes.status).toBe(200);
    expect(Array.isArray(outboxListRes.body.deliveryLogs)).toBe(true);
    expect(
      outboxListRes.body.deliveryLogs.some(
        (l: { outboxId: string }) => l.outboxId === resendRes.body.outbox.id
      )
    ).toBe(true);

    // 4. Duplicate prevention blocks accidental resend when already sent/delivered unless force=true
    await repo.updateEmailOutboxStatus(resendRes.body.outbox.id, {
      status: 'sent',
      providerMessageId: 're_msg_webhook_123',
      lastError: null,
    });

    const dupGuardRes = await request(app)
      .post(`/api/admin/certificates/${code}/resend-email`)
      .set(adminHeaders)
      .send({ recipientEmail: 'rohan@example.com', force: false });
    expect(dupGuardRes.status).toBe(200);
    expect(dupGuardRes.body.duplicatePrevented).toBe(true);

    // 5. Webhook updates outbox status honestly from 'sent' -> 'delivered' -> 'bounced'
    const deliveredWh = await request(app)
      .post('/api/webhooks/resend')
      .send({
        id: 'evt-delivered-1',
        type: 'email.delivered',
        data: { email_id: 're_msg_webhook_123' },
      });
    expect(deliveredWh.status).toBe(200);

    const afterDelivered = (await repo.listEmailOutbox()).find(
      (e) => e.id === resendRes.body.outbox.id
    );
    expect(afterDelivered?.status).toBe('delivered');
    expect(afterDelivered?.deliveredAt).toBeTruthy();

    const bouncedWh = await request(app)
      .post('/api/webhooks/resend')
      .send({
        id: 'evt-bounced-1',
        type: 'email.bounced',
        data: { email_id: 're_msg_webhook_123' },
      });
    expect(bouncedWh.status).toBe(200);

    const afterBounced = (await repo.listEmailOutbox()).find(
      (e) => e.id === resendRes.body.outbox.id
    );
    expect(afterBounced?.status).toBe('bounced');
    expect(afterBounced?.bouncedAt).toBeTruthy();

    // 6. Certificate email HTML includes student name, badge, score, points, verify link & social links
    const bodyHtml = buildCertificateIssuedEmailHtml({
      recipientName: 'Rohan Verma',
      awardTitle: 'Python Mama Special Achievement Award',
      badgeTier: 'gold',
      certificateCode: code,
      points: 850,
      percentage: 92,
      assessmentApplicable: true,
      verificationUrl: `https://python-mama.vercel.app/certificate/verify/${code}`,
    });
    const fullEmailHtml = wrapBrandedEmailHtml(bodyHtml, 'Congratulations Rohan');
    expect(fullEmailHtml).toContain('Rohan Verma');
    expect(fullEmailHtml).toContain('GOLD');
    expect(fullEmailHtml).toContain('850 / 1000');
    expect(fullEmailHtml).toContain('92%');
    expect(fullEmailHtml).toContain(`https://python-mama.vercel.app/certificate/verify/${code}`);
    expect(fullEmailHtml).toContain('https://www.instagram.com/_python_mama/');
    expect(fullEmailHtml).toContain('https://youtube.com/@python_mamaa');
  });

  it('prevents concurrent duplicate issuance, maintains supersededById links on concurrent reissues, and rolls back cleanly on failure', async () => {
    const repo = getRepository();
    const adminHeaders = { 'x-test-user-id': 'v3-atomic-admin', 'x-test-roles': 'super_admin' };
    const studentId = 'v3-atomic-student-1';

    await repo.getOrCreateProfile(studentId, 'Kiran Patel', ['student']);
    await repo.updateCertificateName(studentId, 'Kiran Patel');

    // 1. Concurrent initial 'issue' calls -> strictly 1 succeeds (201), second fails cleanly (409)
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/admin/certificates/manual-issue')
        .set(adminHeaders)
        .send({
          userId: studentId,
          certificateName: 'Kiran Patel',
          badgeTier: 'bronze',
          awardedPoints: 650,
          assessmentApplicable: false,
          internalAdminReason: 'Concurrent issue race test 1',
          mode: 'issue',
          sendEmail: false,
        }),
      request(app)
        .post('/api/admin/certificates/manual-issue')
        .set(adminHeaders)
        .send({
          userId: studentId,
          certificateName: 'Kiran Patel',
          badgeTier: 'bronze',
          awardedPoints: 650,
          assessmentApplicable: false,
          internalAdminReason: 'Concurrent issue race test 2',
          mode: 'issue',
          sendEmail: false,
        }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const initialCert = r1.status === 201 ? r1.body.issuance : r2.body.issuance;

    // 2. Concurrent reissues serialize cleanly -> only 1 active cert & valid supersededById link
    const [re1, re2] = await Promise.all([
      request(app)
        .post(`/api/admin/certificates/${initialCert.certificateCode}/reissue`)
        .set(adminHeaders)
        .send({ certificateName: 'Kiran M. Patel' }),
      request(app)
        .post('/api/admin/certificates/manual-issue')
        .set(adminHeaders)
        .send({
          userId: studentId,
          certificateName: 'Kiran M. Patel II',
          badgeTier: 'gold',
          awardedPoints: 860,
          assessmentApplicable: false,
          internalAdminReason: 'Concurrent reissue race test',
          mode: 'reissue',
          sendEmail: false,
        }),
    ]);
    expect([re1.status, re2.status]).toEqual([201, 201]);

    const allCerts = await repo.listV3Certificates({ userId: studentId });
    const activeCerts = allCerts.filter((c) => c.status === 'active');
    expect(activeCerts).toHaveLength(1);
    expect(allCerts).toHaveLength(3);

    const oldOrig = allCerts.find((c) => c.id === initialCert.id);
    expect(oldOrig?.status).toBe('superseded');
    expect(oldOrig?.supersededById).toBeTruthy();

    // 3. Rollback check: if DB step throws (e.g. strict mode='issue' collision via direct repo),
    // prior active certificate remains active and no transcript/email is emitted
    const outboxBefore = await repo.listEmailOutbox();
    await expect(
      repo.issueV3Certificate(
        {
          ...activeCerts[0],
          id: 'should-rollback-id',
          certificateCode: 'PM-ROLLBACK-CHECK',
        },
        {
          issuanceId: 'should-rollback-id',
          userId: studentId,
          courseId: COURSE_ID,
          dailyScores: [],
          sectionScores: [],
          pdfStoragePath: null,
        },
        { mode: 'issue' }
      )
    ).rejects.toThrow();

    const afterRollbackCerts = await repo.listV3Certificates({ userId: studentId });
    expect(afterRollbackCerts.filter((c) => c.status === 'active')).toHaveLength(1);
    expect(afterRollbackCerts.find((c) => c.certificateCode === 'PM-ROLLBACK-CHECK')).toBeUndefined();
    expect(await repo.listEmailOutbox()).toHaveLength(outboxBefore.length);
  });
});
