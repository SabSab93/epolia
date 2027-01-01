import { pipeline } from 'node:stream/promises';
import { Router, type Request, type Response } from 'express';
import type { BusinessConnection } from '../business/connection.ts';
import { forward, uuid } from '../business/forward.ts';

const base = '/api/admin/student-verifications';
const date = /^20\d{2}-\d{2}-\d{2}$/;

function decision(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return;
  const { status, validFrom, validUntil, rejectionReason } = body as Record<
    string,
    unknown
  >;
  if (
    status === 'APPROVED' &&
    Object.keys(body).length === 3 &&
    typeof validFrom === 'string' &&
    date.test(validFrom) &&
    typeof validUntil === 'string' &&
    date.test(validUntil)
  )
    return { status, validFrom, validUntil };
  if (
    status === 'REJECTED' &&
    Object.keys(body).length === 2 &&
    typeof rejectionReason === 'string' &&
    rejectionReason.trim() &&
    rejectionReason.length <= 500
  )
    return { status, rejectionReason: rejectionReason.trim() };
}

// Only build one of the four operations. No incoming URLs, headers or roles are forwarded.
function operation(req: Request, vercel: boolean) {
  // The /api/:path* rewrite adds a path query parameter. Never use it to build the signed URL.
  const keys = Object.keys(req.query).filter(
    (key) => !(vercel && key === 'path'),
  );
  const { reviewable, after } = req.query;
  const id = req.params.id;
  if (id !== undefined && (typeof id !== 'string' || !uuid.test(id))) return;
  const path = id ? base + '/' + id.toLowerCase() : base;
  if (req.method === 'GET' && req.body === undefined) {
    if (req.route.path === '/:id/document') {
      if (!keys.length) return { url: path + '/document', file: true };
      return;
    }
    if (
      reviewable !== 'true' ||
      keys.some((k) => k !== 'reviewable' && k !== 'after')
    )
      return;
    if (
      after !== undefined &&
      (id || typeof after !== 'string' || !uuid.test(after))
    )
      return;
    return {
      url: path + '?reviewable=true' + (after ? '&after=' + after : ''),
    };
  }
  if (req.method === 'PATCH' && !keys.length) {
    const review = decision(req.body);
    if (review) return { url: path + '/review', body: JSON.stringify(review) };
  }
}

function optionalText(value: unknown) {
  return value === null || typeof value === 'string';
}

function reviewable(item: Record<string, unknown>) {
  const {
    id,
    status,
    scanStatus,
    createdAt,
    firstName,
    lastName,
    validFrom,
    validUntil,
  } = item;
  if (
    status !== 'PENDING' ||
    scanStatus !== 'CLEAN' ||
    !optionalText(firstName) ||
    !optionalText(lastName) ||
    !optionalText(validFrom) ||
    !optionalText(validUntil) ||
    typeof createdAt !== 'string' ||
    typeof id !== 'string' ||
    !uuid.test(id)
  )
    throw new Error('Unexpected verification');
  return {
    id,
    status,
    scanStatus,
    createdAt,
    firstName,
    lastName,
    validFrom,
    validUntil,
  };
}

const errors = new Set([
  'VALIDATION_ERROR',
  'STUDENT_VERIFICATION_NOT_FOUND',
  'STUDENT_DOCUMENT_NOT_FOUND',
  'STUDENT_VERIFICATION_ALREADY_REVIEWED',
  'STUDENT_VERIFICATION_REVIEW_EXPIRED',
  'STUDENT_VERIFICATION_DATES_REQUIRED',
  'STUDENT_VERIFICATION_NOT_EXTENDED',
]);

function forwardRecord(
  connection: BusinessConnection,
  req: Request,
  res: Response,
) {
  const op = operation(req, connection.vercel);
  if (!op) return res.status(400).json({ code: 'VALIDATION_ERROR' });
  return forward(
    connection,
    req,
    res,
    'STUDENT_RECORDS',
    op,
    errors,
    async (upstream) => {
      if (op.file) {
        const file = upstream.headers
          .get('content-disposition')
          ?.match(
            /^attachment;\s*filename=("?)(justificatif\.(?:pdf|jpg|png))\1$/,
          )?.[2];
        if (
          !upstream.body ||
          !file ||
          upstream.headers.get('content-type') !== 'application/octet-stream'
        )
          throw new Error('Unexpected document');
        res.attachment(file).type('application/octet-stream');
        await pipeline(upstream.body, res);
        return;
      }
      const data = await upstream.json();
      if (!req.params.id) {
        const { items, nextCursor } = data;
        if (
          !Array.isArray(items) ||
          items.length > 50 ||
          !(
            nextCursor === null ||
            (typeof nextCursor === 'string' && uuid.test(nextCursor))
          )
        )
          throw new Error('Unexpected page');
        return res.json({ items: items.map(reviewable), nextCursor });
      }
      if (
        typeof req.params.id !== 'string' ||
        data.id !== req.params.id.toLowerCase()
      )
        throw new Error('Unexpected record');
      if (!op.body) return res.json(reviewable(data));
      const { id, status, validFrom, validUntil } = data;
      if (
        status !== req.body.status ||
        !optionalText(validFrom) ||
        !optionalText(validUntil)
      )
        throw new Error('Unexpected decision');
      return res.json({ id, status, validFrom, validUntil });
    },
  );
}

export function recordsRouter(connection?: BusinessConnection) {
  const router = Router();
  if (!connection) {
    router.use((_req, res) => res.sendStatus(503));
    return router;
  }
  const handle = (req: Request, res: Response) =>
    forwardRecord(connection, req, res);
  router.get('/', handle);
  router.get('/:id', handle);
  router.get('/:id/document', handle);
  router.patch('/:id/review', handle);
  return router;
}
