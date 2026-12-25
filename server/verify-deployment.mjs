import request from 'supertest';
import { projectReader } from './dist/modules/project/project.js';
import app from '../api/handler.mjs';
import { createPrismaClient } from './dist/prisma/client.js';

await request(app).get('/api/health').expect(200, { status: 'ok' });
await request(app).get('/api/admin/session').expect(401);
if (process.env.ADMIN_ENV === 'prod') {
  // Check all required tables with the runtime role without reading account data.
  const db = createPrismaClient(process.env.ADMIN_DATABASE_URL, process.env);
  try {
    await db.$queryRaw`SELECT 1 FROM admin.accounts, admin.permissions,
      admin.sessions, admin.invitations WHERE FALSE`;
  } catch {
    throw new Error('Admin production database is not ready');
  } finally {
    await db.$disconnect();
  }
}
console.log('Admin health and access verified');

// A temporary GitHub outage should not prevent an Admin deployment.
if (!process.env.ADMIN_GITHUB_PROJECT_TOKEN?.trim()) {
  console.warn('Admin GitHub check: project=not-configured');
} else {
  const board = await projectReader(process.env)();
  if (board?.source !== 'github') {
    console.warn('Admin GitHub check: project=unavailable');
  } else {
    const published = board.sprints.some((sprint) =>
      sprint.production?.Admin?.some((event) => event.tag),
    );
    const releases = board.adminHistoryUnavailable
      ? 'unavailable'
      : published
        ? 'verified'
        : 'none';
    console.log(`Admin GitHub check: project=live, releases=${releases}`);
  }
}
