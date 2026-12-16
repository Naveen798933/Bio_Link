import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getAllowedOrigins } from './config/env.js';
import { optionalAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import {
  adminApiLimiter,
  preAuthIpLimiter,
  quizMutationLimiter,
  standardApiLimiter,
} from './middleware/rateLimit.js';
import { contentRouter } from './routes/contentRoutes.js';
import { quizRouter } from './routes/quizRoutes.js';
import { codingRouter } from './routes/codingRoutes.js';
import {
  certificateRouter,
  challengeRouter,
  leaderboardRouter,
  studentRouter,
} from './routes/gamificationRoutes.js';
import { adminRouter } from './routes/adminRoutes.js';
import { v3Router } from './routes/v3Routes.js';

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  // Behind Render / reverse proxy: trust first proxy hop for accurate req.ip & rate-limit keys
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} is not allowed by CORS policy`));
        }
      },
      credentials: true,
      exposedHeaders: [
        'Retry-After',
        'RateLimit-Limit',
        'RateLimit-Remaining',
        'RateLimit-Reset',
        'X-Turnstile-Required',
        'Content-Disposition',
      ],
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Bound request lifecycle so hung upstreams cannot exhaust Render dyno sockets
  app.use((req, res, next) => {
    res.setTimeout(30_000, () => {
      if (!res.headersSent) {
        res.status(504).json({ error: 'Request timed out. Please retry.' });
      }
    });
    if (
      req.path.startsWith('/api/student') ||
      req.path.startsWith('/api/admin') ||
      req.path.startsWith('/api/grand-test') ||
      req.path.startsWith('/api/quizzes/attempt')
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // 1. Cheap IP flood gate BEFORE expensive Supabase JWT verification & DB queries
  app.use(preAuthIpLimiter);
  // 2. Populate req.authUser via lightweight 2-query lookup when Bearer token is present
  app.use(optionalAuth);
  // 3. User-isolated rate limiter (falls back to IP for anonymous visitors)
  app.use(standardApiLimiter);

  app.use('/api', contentRouter);
  app.use('/api', v3Router);
  app.use('/api/quizzes', quizMutationLimiter, quizRouter);
  app.use('/api/code', codingRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/challenges', quizMutationLimiter, challengeRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/certificates', certificateRouter);
  app.use('/api/admin', adminApiLimiter, adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
