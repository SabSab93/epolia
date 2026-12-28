import type { ProjectReader } from './modules/project/project.ts';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import { accessRouter } from './modules/auth/access.routes.ts';
import { invitationActivation } from './modules/auth/invitations.routes.ts';
import { authRouter } from './modules/auth/auth.routes.ts';
import type { BusinessConnection } from './modules/business/connection.ts';

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  const status =
    error.status === 400 || error.status === 413 ? error.status : 500;
  res.sendStatus(status);
};

export function createApp(
  db?: PrismaClient,
  key?: Buffer,
  business?: BusinessConnection,
  project?: ProjectReader,
  instagram?: express.RequestHandler,
) {
  const app = express();
  app.use(helmet());
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Register each allowed operation explicitly. Never forward arbitrary paths.
  if (db) {
    if (!key || key.length !== 32)
      throw new Error('Admin second factor key required');
    app.use(express.json({ limit: '8kb' }));
    app.use('/api/admin/invitations', invitationActivation(db, key));
    app.use(
      '/api/admin',
      authRouter(db, key),
      accessRouter(db, business, project, instagram),
    );
  }
  app.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND' });
  });
  app.use(handleError);
  return app;
}
