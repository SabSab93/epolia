import assert from 'node:assert/strict';
import test from 'node:test';
import { createPrismaClient } from '../src/prisma/client.ts';

test('database connections cannot use migration credentials or public tables', () => {
  for (const url of [
    'invalid-secret',
    'postgresql://admin_migrator@127.0.0.1/epolia_admin_test?schema=admin',
    'postgresql://admin_runtime@127.0.0.1/epolia_admin_test?schema=public',
    'postgresql://admin_runtime@db.invalid/epolia_admin_test?schema=admin',
  ]) {
    assert.throws(
      () => createPrismaClient(url),
      /Expected the local Admin database/,
    );
  }
});
