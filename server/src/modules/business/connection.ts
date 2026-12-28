import { createPrivateKey, type KeyObject } from 'node:crypto';

export interface BusinessConnection {
  target: string;
  businessApi: string;
  key: KeyObject;
  vercel: boolean;
}

export function businessConnection(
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
    throw new Error('Invalid business API signing key');
  return { target, businessApi, key, vercel };
}

export interface BusinessOperation {
  url: string;
  body?: string;
  file?: boolean;
}
