import request from 'supertest';
import app from '../api/handler.mjs';

// Check the actual function with the build environment before changing the DEV alias.
await request(app).get('/api/health').expect(200, { status: 'ok' });
await request(app).get('/api/admin/session').expect(401);
console.log('Admin preview health and access verified');
