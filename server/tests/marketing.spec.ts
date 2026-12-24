import { generateKeyPairSync } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { instagramReport } from '../src/modules/marketing/instagram.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const env = {
  ADMIN_GA4_PROPERTY_ID: '123',
  ADMIN_GA4_CLIENT_EMAIL: 'fixture@example.invalid',
  ADMIN_GA4_PRIVATE_KEY: privateKey
    .export({ type: 'pkcs8', format: 'pem' })
    .toString(),
};
const path = '/?start=2026-03-01&end=2026-03-01';
const response = {
  metadata: { timeZone: 'Europe/Paris' },
  rowCount: 1,
  rows: [
    {
      dimensionValues: [{ value: '20260301' }],
      metricValues: [{ value: '0' }],
    },
  ],
};
function api(send: typeof fetch, config: NodeJS.ProcessEnv = env) {
  return request(express().get('/', instagramReport(config, send)));
}
test('without approved configuration or valid dates it never calls Google', async () => {
  let calls = 0;
  const send = async () => {
    calls++;
    return Response.json({});
  };
  await api(send, {}).get(path).expect(503, { code: 'ANALYTICS_DISABLED' });
  await api(send).get('/?start=2026-02-30&end=2026-03-01').expect(400);
  await api(send).get('/?start=2026-03-02&end=2026-03-01').expect(400);
  assert.equal(calls, 0);
});
test('reads only the three exact Instagram tags with the read-only scope and preserves zero', async () => {
  const result = await api(async (url, init) => {
    assert.equal(init?.redirect, 'error');
    if (url === 'https://oauth2.googleapis.com/token') {
      const claim = jwt.verify(
        (init?.body as URLSearchParams).get('assertion')!,
        publicKey,
        { algorithms: ['RS256'], audience: url },
      );
      assert.equal(
        (claim as jwt.JwtPayload).scope,
        'https://www.googleapis.com/auth/analytics.readonly',
      );
      return Response.json({ access_token: 'only-on-server' });
    }
    assert.equal(
      url,
      'https://analyticsdata.googleapis.com/v1beta/properties/123:runReport',
    );
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.metrics, [{ name: 'sessions' }]);
    assert.deepEqual(body.dimensions, [{ name: 'date' }]);
    const expected = {
      sessionManualSource: 'instagram',
      sessionManualMedium: 'social',
      sessionManualCampaignName: 'lancement_epolia',
    };
    assert.deepEqual(
      body.dimensionFilter.andGroup.expressions,
      Object.entries(expected).map(([fieldName, value]) => ({
        filter: {
          fieldName,
          stringFilter: { matchType: 'EXACT', value, caseSensitive: true },
        },
      })),
    );
    return Response.json(response);
  })
    .get(path)
    .expect(200);
  assert.deepEqual(result.body.days, [{ date: '2026-03-01', sessions: 0 }]);
  assert(!result.text.includes('only-on-server'));
});
test('never converts unavailable, filtered or partial reports into zero', async () => {
  for (const data of [
    { ...response, rows: [] },
    { ...response, metadata: { timeZone: 'UTC' } },
    {
      ...response,
      metadata: { ...response.metadata, subjectToThresholding: true },
    },
    { ...response, rowCount: 2 },
  ]) {
    await api(async (url) =>
      Response.json(
        String(url).includes('oauth2') ? { access_token: 'server-only' } : data,
      ),
    )
      .get(path)
      .expect(503, { code: 'REPORT_UNAVAILABLE' });
  }
});
