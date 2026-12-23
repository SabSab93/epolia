const localApi = 'http://127.0.0.1:3000';
const sharedApi = 'https://epolia-api-dev.onrender.com';

export function readConfig(env: NodeJS.ProcessEnv) {
  const port = env.PORT ?? '3001';
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
    throw new Error('Invalid PORT');
  }

  const target = env.ADMIN_ENV ?? 'local';
  if (!['local', 'dev', 'pp'].includes(target)) {
    throw new Error('Invalid ADMIN_ENV');
  }
  const businessApi = target === 'local' ? localApi : sharedApi;
  if (
    env.BUSINESS_API_URL !== undefined &&
    env.BUSINESS_API_URL !== businessApi
  ) {
    throw new Error('Invalid BUSINESS_API_URL for this environment');
  }
  return { port: Number(port), target, businessApi };
}
