import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getAllowedOrigins } from './config/env.js';
import { optionalAuth } from './middleware/auth.js';
import { standardApiLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';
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

  app.use(helmet());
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
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(standardApiLimiter);
  app.use(optionalAuth);

  app.use('/api', contentRouter);
  app.use('/api', v3Router);
  app.use('/api/quizzes', quizRouter);
  app.use('/api/code', codingRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/challenges', challengeRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/certificates', certificateRouter);
  app.use('/api/admin', adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
