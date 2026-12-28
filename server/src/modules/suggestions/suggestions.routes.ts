import { Router, type Request, type Response } from 'express';
import type { BusinessConnection } from '../business/connection.ts';
import { forward, uuid } from '../business/forward.ts';

const base = '/api/admin/student-specialty-suggestions';
const catalog = '/api/education-catalog/candidates';
const errors = new Set([
  'VALIDATION_ERROR',
  'BUSINESS_API_PENDING',
  'SPECIALTY_SUGGESTION_NOT_FOUND',
  'SPECIALTY_SUGGESTION_NOT_IN_CATALOG',
  'SPECIALTY_SUGGESTION_ALREADY_REVIEWED',
  'SUGGESTION_AUTHORIZATION_USED',
]);

function operation(req: Request, vercel: boolean) {
  // Ignore Vercel's rewrite parameter. Never forward a user-supplied path.
  const keys = Object.keys(req.query).filter((k) => !(vercel && k === 'path'));
  if (req.method === 'GET' && req.body === undefined) {
    if (req.route.path === '/catalog')
      return keys.length ? undefined : { url: catalog };
    if (keys.some((k) => k !== 'after' && k !== 'email')) return;
    const { email, after } = req.query;
    const query = new URLSearchParams();
    if (email !== undefined) {
      if (email !== 'pending') return;
      query.set('email', email);
    }
    if (after !== undefined) {
      if (typeof after !== 'string' || !uuid.test(after)) return;
      query.set('after', after);
    }
    return { url: base + (query.size ? '?' + query.toString() : '') };
  }
  const id = req.params.id;
  if (
    req.method !== 'POST' ||
    keys.length ||
    typeof id !== 'string' ||
    !uuid.test(id)
  )
    return;
  if (
    !req.body ||
    Array.isArray(req.body) ||
    Object.keys(req.body).length !== 2
  )
    return;
  const { status, serviceId, reason } = req.body;
  const url = base + '/' + id.toLowerCase() + '/decision';
  if (
    status === 'APPROVED' &&
    typeof serviceId === 'string' &&
    /^hors-cesu-[1-9]\d{0,9}$/.test(serviceId)
  )
    return { url, body: JSON.stringify({ status, serviceId }) };
  if (
    status === 'REJECTED' &&
    typeof reason === 'string' &&
    reason.trim() &&
    reason.length <= 1000 &&
    !reason.includes('\0')
  )
    return { url, body: JSON.stringify({ status, reason: reason.trim() }) };
}

function suggestion(row: Record<string, unknown>, pendingEmail: boolean) {
  const {
    id,
    domainId,
    name,
    description,
    status,
    serviceId,
    rejectionReason,
    createdAt,
    reviewedAt,
  } = row;
  if (
    typeof id !== 'string' ||
    !uuid.test(id) ||
    typeof domainId !== 'string' ||
    typeof name !== 'string' ||
    typeof description !== 'string' ||
    typeof createdAt !== 'string' ||
    !(pendingEmail
      ? typeof reviewedAt === 'string' &&
        ((status === 'APPROVED' &&
          typeof serviceId === 'string' &&
          rejectionReason === null) ||
          (status === 'REJECTED' &&
            typeof rejectionReason === 'string' &&
            serviceId === null))
      : status === 'PENDING' &&
        reviewedAt === null &&
        serviceId === null &&
        rejectionReason === null)
  )
    throw new Error('Unexpected suggestion');
  return {
    id,
    domainId,
    name,
    description,
    status,
    serviceId,
    rejectionReason,
    createdAt,
    reviewedAt,
  };
}

export function suggestionsRouter(connection?: BusinessConnection) {
  const router = Router();
  if (!connection) {
    router.use((_req, res) =>
      res.status(503).json({ code: 'BUSINESS_API_PENDING' }),
    );
    return router;
  }
  const handle = (req: Request, res: Response) => {
    const op = operation(req, connection.vercel);
    if (!op) return res.status(400).json({ code: 'VALIDATION_ERROR' });
    return forward(
      connection,
      req,
      res,
      'SERVICES',
      op,
      errors,
      async (upstream) => {
        const data = await upstream.json();
        if (op.body) {
          const { id, status, emailStatus } = data;
          if (
            id !== String(req.params.id).toLowerCase() ||
            status !== req.body.status ||
            !['SENT', 'PENDING', 'AWAITING_VERIFIED_EMAIL'].includes(
              emailStatus,
            )
          )
            throw new Error('Unexpected decision');
          return res.json({ id, status, emailStatus });
        }
        if (!Array.isArray(data)) throw new Error('Unexpected list');
        if (op.url === catalog)
          return res.json(
            data.map(({ id, domainId, label, family }) => {
              if (
                ![id, domainId, label, family].every(
                  (value) => typeof value === 'string',
                )
              )
                throw new Error('Unexpected service');
              return { id, domainId, label, family };
            }),
          );
        if (data.length > 50) throw new Error('Unexpected page');
        return res.json(
          data.map((row) => suggestion(row, req.query.email === 'pending')),
        );
      },
    );
  };
  router.get('/', handle);
  router.get('/catalog', handle);
  router.post('/:id/decision', handle);
  return router;
}
