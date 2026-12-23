import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { TOTP, Secret } from 'otpauth';
import { enroll } from '../../src/modules/auth/enrollment.ts';
import { owner, disconnect } from './fixture.ts';

const secret = new Secret({ size: 20 });
const key = randomBytes(32);
const input = {
  email: 'first@example.invalid',
  password: randomUUID(),
  secret: secret.base32,
  code: new TOTP({ secret }).generate(),
};
try {
  await assert.rejects(
    enroll(owner, key, 'create', input),
    /Bootstrap required/,
  );
  await enroll(owner, key, 'bootstrap', input);
  assert.equal(await owner.grant.count({ where: { permission: 'FULL' } }), 1);
} finally {
  await disconnect();
}
