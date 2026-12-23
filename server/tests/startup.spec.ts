import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import test from 'node:test';

test('startup fails if another process owns the port', async (t) => {
  const listener = createServer().listen(0, '127.0.0.1');
  t.after(() => listener.close());
  await once(listener, 'listening');
  const address = listener.address();
  assert.ok(address && typeof address !== 'string');
  const start = spawnSync(process.execPath, ['src/server.ts'], {
    env: { PORT: String(address.port) },
    encoding: 'utf8',
    timeout: 30000,
  });
  assert.equal(start.status, 1);
  assert.match(start.stderr, /Unable to start the Admin server/);
  assert.equal(start.stdout, '');
});
