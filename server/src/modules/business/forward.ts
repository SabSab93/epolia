import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { BusinessConnection, BusinessOperation } from './connection.ts';

export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function forward(
  connection: BusinessConnection,
  req: Request,
  res: Response,
  scope: 'STUDENT_RECORDS' | 'SERVICES',
  op: BusinessOperation,
  errors: Set<string>,
  success: (upstream: globalThis.Response) => Promise<void | Response>,
) {
  const { id: actor, expiresAt } = res.locals.account;
  const now = Math.floor(Date.now() / 1000);
  const exp = Math.min(now + 30, Math.floor(expiresAt.getTime() / 1000));
  if (exp <= now) return res.sendStatus(401);
  const requestId = randomUUID();
  res.set('X-Request-Id', requestId);
  const proof = jwt.sign(
    {
      scope,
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
      if (
        [400, 404, 409].includes(upstream.status) ||
        (scope === 'SERVICES' && upstream.status === 503)
      ) {
        const { code } = await upstream.json();
        if (errors.has(code)) return res.status(upstream.status).json({ code });
      }
      await upstream.body?.cancel();
      return res.status(503).json({ code: 'BUSINESS_API_UNAVAILABLE' });
    }
    return await success(upstream);
  } catch {
    // A lost response can mean a committed decision. Never retry a write here.
    if (!res.headersSent && !res.destroyed)
      res.status(503).json({ code: 'BUSINESS_API_UNAVAILABLE' });
  }
}
