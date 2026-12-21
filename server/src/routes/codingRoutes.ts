import crypto from 'node:crypto';
import { Router } from 'express';
import { XP_CONFIG } from '../data/store.js';
import { getRepository } from '../repositories/index.js';
import { evaluateCodeAgainstTests } from '../grading/sandboxClient.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  adaptiveTurnstileGuard,
  codeExecutionLimiter,
} from '../middleware/rateLimit.js';
import { codeExecutionSchema } from '../validators/schemas.js';

export const codingRouter = Router();

codingRouter.post('/run', codeExecutionLimiter, async (req, res, next) => {
  try {
    const repo = getRepository();
    const body = codeExecutionSchema.parse(req.body);
    const q = await repo.getQuestionById(body.questionId);
    if (!q || q.publicationStatus !== 'published') throw new HttpError(404, 'Coding question not found');

    if (!(await repo.getPublishedNoteDays()).includes(q.dayNumber)) {
      throw new HttpError(403, 'Question is not published');
    }

    const sampleTests = q.sampleTestCases ?? [
      {
        id: 'adhoc',
        stdin: body.stdin ?? '',
        expectedOutput: q.expectedOutput ?? '',
        isHidden: false,
        marksWeight: 1,
      },
    ];

    const result = await evaluateCodeAgainstTests(
      body.sourceCode,
      sampleTests,
      q.immutablePrefix
    );

    const submissionId = crypto.randomUUID();
    await repo.saveCodingSubmission({
      id: submissionId,
      attemptId: body.attemptId,
      userId: req.authUser?.id,
      questionId: q.id,
      sourceCode: body.sourceCode,
      mode: 'sample',
      evaluation: result,
    });

    res.json({ submissionId, ...result });
  } catch (err) {
    next(err);
  }
});

codingRouter.post(
  '/submit',
  codeExecutionLimiter,
  adaptiveTurnstileGuard,
  async (req, res, next) => {
  try {
    const repo = getRepository();
    const body = codeExecutionSchema.parse(req.body);
    const q = await repo.getQuestionById(body.questionId);
    if (!q || q.publicationStatus !== 'published') throw new HttpError(404, 'Coding question not found');

    const publishedDays = await repo.getPublishedNoteDays();
    if (!publishedDays.includes(q.dayNumber)) {
      throw new HttpError(403, 'Question is not published');
    }

    const allTests = [...(q.sampleTestCases ?? []), ...(q.hiddenTestCases ?? [])];
    const result = await evaluateCodeAgainstTests(
      body.sourceCode,
      allTests,
      q.immutablePrefix
    );

    const submissionId = crypto.randomUUID();
    await repo.saveCodingSubmission({
      id: submissionId,
      attemptId: body.attemptId,
      userId: req.authUser?.id,
      questionId: q.id,
      sourceCode: body.sourceCode,
      mode: 'official',
      evaluation: result,
    });

    if (result.status === 'Evaluation Unavailable') {
      res.status(503).json({ submissionId, ...result });
      return;
    }

    let xpAwarded = 0;
    if (req.authUser && result.status === 'Accepted') {
      xpAwarded = (
        await repo.awardXpIdempotent(
          req.authUser.id,
          'coding_challenge_solved',
          XP_CONFIG.solveCodingChallenge,
          `coding:${req.authUser.id}:${q.id}`
        )
      ).awarded;
      await repo.grantBadge(req.authUser.id, 'coding_hero');
    }

    res.json({ submissionId, xpAwarded, ...result });
  } catch (err) {
    next(err);
  }
});

codingRouter.get('/submission/:submissionId', async (req, res, next) => {
  try {
    const item = await getRepository().getCodingSubmission(
      String(req.params.submissionId)
    );
    if (!item) {
      throw new HttpError(404, 'Submission not found');
    }
    const ownerId =
      item.userId ?? item.user_id
        ? String(item.userId ?? item.user_id)
        : null;
    if (ownerId) {
      if (!req.authUser) {
        throw new HttpError(401, 'Authentication required to view this submission');
      }
      const isPrivileged = req.authUser.roles.some(
        (r) => r === 'admin' || r === 'super_admin'
      );
      if (req.authUser.id !== ownerId && !isPrivileged) {
        throw new HttpError(403, 'You do not have permission to view this submission');
      }
    }
    res.json(item);
  } catch (err) {
    next(err);
  }
});
