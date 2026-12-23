import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string) {
  if (password.length < 12 || password.length > 128) {
    throw new Error('Expected 12 to 128 characters');
  }
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(password, salt)).toString('hex');
}

export async function verifyPassword(password: string, encoded?: string) {
  const [salt, hash] = encoded?.split(':') ?? [];
  const key = await derive(password, salt || '0'.repeat(32));
  const expected = Buffer.from(hash || '', 'hex');
  return expected.length === key.length && timingSafeEqual(key, expected);
}
