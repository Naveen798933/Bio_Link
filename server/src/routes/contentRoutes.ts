import { Router } from 'express';
import { z } from 'zod';
import { getRepository } from '../repositories/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { serverEnv } from '../config/env.js';
import {
  getOrSetPublicCache,
  getPublicCacheStats,
} from '../services/publicCache.js';
import { certificateRenderSemaphore } from '../services/concurrencyGuard.js';
import {
  isNoteRowPublicEligible,
  mapNoteTopicRowToApi,
  sanitizePublicSettings,
} from '../services/cmsMappers.js';

export const contentRouter = Router();

const PUBLIC_CACHE_HEADER = 'public, max-age=45, stale-while-revalidate=90';

contentRouter.get('/health', async (_req, res, next) => {
  try {
    const started = performance.now();
    const publishedDays = await getRepository().getPublishedNoteDays();
    const dbLatencyMs = Math.round(performance.now() - started);
    const mem = process.memoryUsage();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'python-mama-api',
      storage: 'supabase-postgresql',
      uptimeSeconds: Math.round(process.uptime()),
      dbLatencyMs,
      memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
      sandboxConfigured: Boolean(serverEnv.pythonSandboxUrl),
      turnstileConfigured: Boolean(process.env.TURNSTILE_SECRET_KEY),
      renderQueue: certificateRenderSemaphore.metrics(),
      publicCache: getPublicCacheStats(),
      publishedDays,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/settings/public', async (_req, res, next) => {
  try {
    const payload = await getOrSetPublicCache(
      'settings:public',
      45_000,
      async () => {
        const raw = await getRepository().getSiteSettings();
        return { settings: sanitizePublicSettings(raw) };
      }
    );
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/notes', async (_req, res, next) => {
  try {
    const payload = await getOrSetPublicCache('notes:catalog', 45_000, async () => {
      const rawNotes = await getRepository().getNotesCatalog(false);
      const notes = rawNotes.map((row) => mapNoteTopicRowToApi(row));
      return { notes };
    });
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(payload);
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
    const payload = await getOrSetPublicCache(`notes:day:${day}`, 45_000, async () => {
      const raw = await getRepository().getNoteDetail(day);
      if (!raw || !isNoteRowPublicEligible(raw)) return null;
      return {
        ...raw,
        normalized: mapNoteTopicRowToApi(raw),
      };
    });
    if (!payload) throw new HttpError(404, 'Lesson not found');
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/companies', async (_req, res, next) => {
  try {
    const payload = await getOrSetPublicCache('careers:companies', 45_000, async () => ({
      companies: await getRepository().getCompanies(false),
    }));
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/companies/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug);
    const company = await getOrSetPublicCache(`careers:company:${slug}`, 45_000, async () => {
      const c = await getRepository().getCompanyBySlug(slug);
      if (!c || c.status === 'archived' || c.status === 'draft' || c.isActive === false) {
        return null;
      }
      return c;
    });
    if (!company) throw new HttpError(404, 'Company not found');
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(company);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/opportunities', async (_req, res, next) => {
  try {
    const payload = await getOrSetPublicCache(
      'careers:opportunities',
      45_000,
      async () => ({
        opportunities: await getRepository().getOpportunities({ includeNonPublic: false }),
      })
    );
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

contentRouter.get('/opportunities/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug);
    const opp = await getOrSetPublicCache(`careers:opportunity:${slug}`, 45_000, () =>
      getRepository().getOpportunityBySlug(slug, false)
    );
    if (!opp) throw new HttpError(404, 'Opportunity not found');
    res.setHeader('Cache-Control', PUBLIC_CACHE_HEADER);
    res.json(opp);
  } catch (err) {
    next(err);
  }
});

// Analytics is anonymous by design; constrain payload size and event names to
// avoid arbitrary data accumulating in the production database.
const publicAnalyticsSchema = z.object({
  eventName: z.enum([
    'public_page_view', 'homepage_visit', 'notes_page_visit', 'note_detail_visit',
    'pdf_download_click', 'company_card_click', 'job_detail_visit', 'apply_now_click',
    'instagram_click', 'youtube_click', 'share_click',
    'notification_view', 'notification_click', 'notification_dismiss',
  ]),
  metadata: z.record(z.string().max(64),
    z.union([z.string().max(512), z.number().finite(), z.boolean()])
  ).refine(value => Object.keys(value).length <= 20, 'Too many analytics fields').default({}),
});

contentRouter.post('/analytics', async (req, res, next) => {
  try {
    const body = publicAnalyticsSchema.parse(req.body);
    try {
      await getRepository().recordAnalyticsEvent(body.eventName, req.authUser?.id, body.metadata);
    } catch {
      // Analytics remains non-blocking when storage is unavailable.
    }
    res.status(202).json({ recorded: true });
  } catch (err) {
    next(err);
  }
});
