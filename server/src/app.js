import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import { env } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import quizRoutes from './routes/quiz.routes.js';
import sessionRoutes from './routes/session.routes.js';
import { errorHandler, notFound } from './middleware/error.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  // CSP tuned for the SPA: hashed local bundles and fonts, quiz media from any https host,
  // and websockets.
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'media-src': ["'self'", 'data:', 'blob:', 'https:'],
        'connect-src': ["'self'", 'ws:', 'wss:', 'data:', 'blob:'],
        'font-src': ["'self'", 'data:'],
        // Railway already serves https. Forcing it here would break running the same build
        // from a laptop on the local wifi, where there is no certificate.
        'upgrade-insecure-requests': null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') app.use('/api', morgan(env.NODE_ENV === 'production' ? 'tiny' : 'dev'));

  const limit = (max) => rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a minute and try again' },
  });
  app.use('/api', limit(env.RATE_LIMIT_MAX));
  app.use(['/api/v1/auth/login', '/api/v1/auth/register'], limit(env.AUTH_RATE_LIMIT_MAX));

  app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/quizzes', quizRoutes);
  app.use('/api/v1/sessions', sessionRoutes);

  // Production: serve the built client (single-service deploy, e.g. Railway).
  // Hashed assets never change, so they are cached for good; index.html stays fresh so deploys show up.
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(clientDist, { index: false, maxAge: '7d' }));
    app.get('*', (req, res, next) => {
      // Only pages fall back to the app. A missing file must be a 404, not a page of HTML.
      if (/^\/(api|socket\.io)\//.test(req.path) || path.extname(req.path)) return next();
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
