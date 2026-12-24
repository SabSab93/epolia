import {
  createHash,
  createPrivateKey,
  randomUUID,
  type KeyObject,
} from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';

const base = '/api/admin/student-verifications';
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const date = /^20\d{2}-\d{2}-\d{2}$/;

export interface RecordsConnection {
  target: string;
  businessApi: string;
  key: KeyObject;
  vercel: boolean;
}

export function recordsConnection(
  target: string,
  businessApi: string,
  pem?: string,
  vercel = false,
) {
  if (pem === undefined) return;
  const key = createPrivateKey(pem.replaceAll('\\n', '\n'));
  if (
    key.asymmetricKeyType !== 'rsa' ||
    (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
  )
    throw new Error('Invalid records signing key');
  return { target, businessApi, key, vercel };
}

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
  'STUDENT_DOCUMENT_SCAN_NOT_CLEAN',
]);

async function forward(
  connection: RecordsConnection,
  req: Request,
  res: Response,
) {
  const op = operation(req, connection.vercel);
  if (!op) return res.status(400).json({ code: 'VALIDATION_ERROR' });
  const { id: actor, expiresAt } = res.locals.account;
  const now = Math.floor(Date.now() / 1000);
  const exp = Math.min(now + 30, Math.floor(expiresAt.getTime() / 1000));
  if (exp <= now) return res.sendStatus(401);
  const requestId = randomUUID();
  res.set('X-Request-Id', requestId);
  const proof = jwt.sign(
    {
      scope: 'STUDENT_RECORDS',
      method: req.method,
      path: op.url,
      digest: createHash('sha256')
        .update(op.body ?? '')
        .digest('hex'),
      iat: now,
      exp,
    },
    connection.key,
    {
      algorithm: 'RS256',
      subject: actor,
      jwtid: requestId,
      issuer: 'epolia-admin:' + connection.target,
      audience: 'epolia-back:' + connection.target,
    },
  );
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  try {
    const upstream = await fetch(connection.businessApi + op.url, {
      method: req.method,
      body: op.body,
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + proof,
        ...(op.body ? { 'Content-Type': 'application/json' } : {}),
      },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    });
    if (upstream.status !== 200) {
      if (upstream.status === 401 || upstream.status === 403) {
        await upstream.body?.cancel();
        return res.status(503).json({ code: 'BUSINESS_API_ACCESS_DENIED' });
      }
      if ([400, 404, 409].includes(upstream.status)) {
        const { code } = await upstream.json();
        if (errors.has(code)) return res.status(upstream.status).json({ code });
      }
      await upstream.body?.cancel();
      return res.status(503).json({ code: 'BUSINESS_API_UNAVAILABLE' });
    }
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
    if (status !== req.body.status) throw new Error('Unexpected decision');
    return res.json({ id, status, validFrom, validUntil });
  } catch {
    // A lost response can mean a committed decision. Never retry a write here.
    if (!res.headersSent && !res.destroyed)
      res.status(503).json({ code: 'BUSINESS_API_UNAVAILABLE' });
  }
}

export function recordsRouter(connection?: RecordsConnection) {
  const router = Router();
  if (!connection) {
    router.use((_req, res) =>
      res.status(503).json({ code: 'BUSINESS_API_PENDING' }),
    );
    return router;
  }
  const handle = (req: Request, res: Response) => forward(connection, req, res);
  router.get('/', handle);
  router.get('/:id', handle);
  router.get('/:id/document', handle);
  router.patch('/:id/review', handle);
  return router;
}
