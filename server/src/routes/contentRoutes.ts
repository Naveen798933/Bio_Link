import { Router } from 'express';
import { getRepository } from '../repositories/index.js';
import { HttpError } from '../middleware/errorHandler.js';

export const contentRouter = Router();

contentRouter.get('/health', async (_req, res, next) => {
  try {
    const publishedDays = await getRepository().getPublishedNoteDays();
    res.json({
      ok: true,
      service: 'python-mama-api',
      storage: 'supabase-postgresql',
      publishedDays,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/notes', async (_req, res, next) => {
  try {
    const notes = await getRepository().getNotesCatalog(false);
    res.json({ notes });
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/notes/:day', async (req, res, next) => {
  try {
    const day = Number(req.params.day);
    if (!Number.isInteger(day) || day < 1 || day > 100) {
      throw new HttpError(404, 'Lesson not found');
    }
    const note = await getRepository().getNoteDetail(day);
    if (!note) throw new HttpError(404, 'Lesson not found');
    res.json(note);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/companies', async (_req, res, next) => {
  try {
    res.json({ companies: await getRepository().getCompanies() });
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/companies/:slug', async (req, res, next) => {
  try {
    const company = await getRepository().getCompanyBySlug(req.params.slug);
    if (!company) throw new HttpError(404, 'Company not found');
    res.json(company);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/opportunities', async (_req, res, next) => {
  try {
    res.json({ opportunities: await getRepository().getOpportunities() });
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/opportunities/:slug', async (req, res, next) => {
  try {
    const opp = await getRepository().getOpportunityBySlug(req.params.slug);
    if (!opp) throw new HttpError(404, 'Opportunity not found');
    res.json(opp);
  } catch (err) {
    next(err);
  }
});

contentRouter.post('/analytics', async (req, res) => {
  const eventName = String(req.body?.eventName || 'unknown').slice(0, 80);
  const metadata =
    typeof req.body?.metadata === 'object' && req.body.metadata !== null
      ? (req.body.metadata as Record<string, unknown>)
      : {};
  try {
    await getRepository().recordAnalyticsEvent(
      eventName,
      req.authUser?.id,
      metadata
    );
  } catch {
    // Non-blocking analytics
  }
  res.status(202).json({ recorded: true });
});
