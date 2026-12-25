const localApi = 'http://127.0.0.1:3000';
const devApi = 'https://epolia-api-dev.onrender.com';

export function readConfig(env: NodeJS.ProcessEnv) {
  const port = env.PORT ?? '3001';
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
    throw new Error('Invalid PORT');
  }

  const target = env.ADMIN_ENV ?? 'local';
  if (!['local', 'dev', 'prod'].includes(target)) {
    throw new Error('Invalid ADMIN_ENV');
  }
  // Production has no student API yet. Never fall back to the DEV service.
  if (target === 'prod') {
    if (
      env.BUSINESS_API_URL !== undefined ||
      env.ADMIN_RECORDS_PRIVATE_KEY !== undefined
    ) {
      throw new Error('Student records are disabled in production');
    }
    return { port: Number(port), target, businessApi: undefined };
  }
  const businessApi = target === 'local' ? localApi : devApi;
  if (
    env.BUSINESS_API_URL !== undefined &&
    env.BUSINESS_API_URL !== businessApi
  ) {
    throw new Error('Invalid BUSINESS_API_URL for this environment');
  }
  return { port: Number(port), target, businessApi };
}
