import express from 'express';
import helmet from 'helmet';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Register each allowed operation explicitly. Never forward arbitrary paths.
  app.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND' });
  });
  return app;
}
