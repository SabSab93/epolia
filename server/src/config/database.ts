export function assertLocalDatabase(
  value: string,
  role: 'admin_migrator' | 'admin_runtime',
) {
  const db = URL.parse(value);
  if (
    !db ||
    db.protocol !== 'postgresql:' ||
    db.hostname !== '127.0.0.1' ||
    db.username !== role ||
    db.pathname !== '/epolia_admin_test' ||
    db.search !== '?schema=admin' ||
    db.hash
  ) {
    throw new Error('Expected the local Admin database and matching role');
  }
}
