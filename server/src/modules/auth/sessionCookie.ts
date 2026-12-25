import type { Request, Response } from 'express';
import type { startSession } from './session.ts';

// Only the local Vite proxy runs over HTTP. Hosted cookies stay on their exact host.
function isLocal(req: Request) {
  return (
    !req.secure && ['localhost', '127.0.0.1', '[::1]'].includes(req.hostname)
  );
}

function cookieName(req: Request) {
  return isLocal(req) ? 'epolia-admin-local' : '__Host-epolia-admin';
}

// Browsers cannot add the custom header cross-origin without a successful preflight.
export function isAdminRequest(req: Request) {
  if (!req.secure && !isLocal(req)) return false;
  const site = req.get('Sec-Fetch-Site');
  const origin = req.get('Origin');
  return (
    req.get('X-Epolia-Admin') === '1' &&
    (!site || site === 'same-origin') &&
    (!origin || origin === `${req.protocol}://${req.get('host')}`)
  );
}

export function sessionToken(req: Request) {
  if (!isAdminRequest(req)) return;
  const prefix = cookieName(req) + '=';
  const values = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(prefix));
  if (values?.length !== 1) return;
  const value = values[0].slice(prefix.length);
  return /^[\w-]{43}$/.test(value) ? value : undefined;
}

export function sessionCookie(
  req: Request,
  res: Response,
  session?: Awaited<ReturnType<typeof startSession>>,
) {
  const local = isLocal(req);
  const options = {
    httpOnly: true,
    secure: !local,
    sameSite: 'strict' as const,
    path: local ? '/api/admin' : '/',
  };
  if (!session) return res.clearCookie(cookieName(req), options);
  return res.cookie(cookieName(req), session.token, {
    ...options,
    expires: session.expiresAt,
  });
}
