import { instagramReport } from '../marketing/instagram.ts';
import type { ProjectReader } from '../project/project.ts';
import { Router, type RequestHandler } from 'express';
import { Permission, type PrismaClient } from '@prisma/client';
import { sessionToken } from './sessionCookie.ts';
import { currentSession } from './session.ts';
import { validPermissions } from './permissions.ts';
import { teamInvitations } from './invitations.routes.ts';
import type { BusinessConnection } from '../business/connection.ts';
import { recordsRouter } from '../records/records.routes.ts';
import { suggestionsRouter } from '../suggestions/suggestions.routes.ts';

export function accessRouter(
  db: PrismaClient,
  business?: BusinessConnection,
  project?: ProjectReader,
  instagram: RequestHandler = instagramReport({}),
) {
  const router = Router();
  function requirePermission(permission: Permission): RequestHandler {
    return async (req, res, next) => {
      const account = await currentSession(db, sessionToken(req));
      if (!account) return res.sendStatus(401);
      if (
        !account.permissions.includes('FULL') &&
        !account.permissions.includes(permission)
      )
        return res.sendStatus(403);
      res.locals.account = account;
      next();
    };
  }

  for (const permission of Object.values(Permission)) {
    router.get(
      '/access/' + permission,
      requirePermission(permission),
      (_req, res) => res.sendStatus(204),
    );
  }

  router.get('/marketing/instagram', requirePermission('MARKETING'), instagram);
  router.get('/project', requirePermission('PROJECT'), async (_req, res) => {
    const board = await project?.();
    if (!board) return res.status(503).json({ code: 'PROJECT_UNAVAILABLE' });
    return res.json(board);
  });

  router.use(
    '/student-verifications',
    requirePermission('STUDENT_RECORDS'),
    recordsRouter(business),
  );
  router.use(
    '/student-specialty-suggestions',
    requirePermission('SERVICES'),
    suggestionsRouter(business),
  );

  router.use('/team', requirePermission('FULL'));
  router.use('/team/invitations', teamInvitations(db));
  router.get('/team', async (_req, res) => {
    const accounts = await db.account.findMany({
      where: { active: true },
      orderBy: { email: 'asc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        permissions: { select: { permission: true } },
      },
    });
    return res.json({
      accounts: accounts.map(
        ({ id, email, firstName, lastName, permissions }) => ({
          id,
          email,
          firstName,
          lastName,
          permissions: permissions.map((p) => p.permission),
        }),
      ),
    });
  });

  router.put('/team/:id/permissions', async (req, res) => {
    const accountId = req.params.id;
    const permissions: unknown = req.body?.permissions;
    const expected: unknown = req.body?.expectedPermissions;
    if (
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(accountId) ||
      !validPermissions(permissions) ||
      !validPermissions(expected)
    )
      return res.sendStatus(400);
    const status = await db.$transaction(async (tx) => {
      // Serialize changes and recheck the caller after waiting for any other editor.
      await tx.$executeRaw`LOCK TABLE admin.permissions IN SHARE ROW EXCLUSIVE MODE`;
      const editor = await currentSession(tx, sessionToken(req));
      if (!editor) return 401;
      if (!editor.permissions.includes('FULL')) return 403;
      const target = await tx.account.findUnique({
        where: { id: accountId, active: true },
        select: { permissions: { select: { permission: true } } },
      });
      if (!target) return 404;
      if (
        target.permissions.length !== expected.length ||
        target.permissions.some(
          ({ permission }) => !expected.includes(permission),
        )
      )
        return 'PERMISSIONS_CHANGED';
      if (
        !permissions.includes('FULL') &&
        !(await tx.grant.count({
          where: {
            permission: 'FULL',
            accountId: { not: accountId },
            account: { active: true },
          },
        }))
      )
        return 409;
      await tx.grant.deleteMany({ where: { accountId } });
      if (permissions.length)
        await tx.grant.createMany({
          data: permissions.map((permission) => ({ accountId, permission })),
        });
      return 204;
    });
    if (status === 'PERMISSIONS_CHANGED')
      return res.status(409).json({ code: status });
    if (status === 409)
      return res.status(409).json({ code: 'LAST_FULL_ACCESS' });
    return res.sendStatus(status);
  });
  return router;
}
