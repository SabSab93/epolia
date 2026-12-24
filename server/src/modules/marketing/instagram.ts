import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';

const campaign = 'lancement_epolia';
const source = 'instagram';
const medium = 'social';
const tokenUrl = 'https://oauth2.googleapis.com/token';
const scope = 'https://www.googleapis.com/auth/analytics.readonly';
const dayMs = 86_400_000;

function validDay(input: unknown): input is string {
  return (
    typeof input === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(input) &&
    Number.isFinite(Date.parse(input)) &&
    new Date(input).toISOString().slice(0, 10) === input
  );
}

function reportBody(startDate: string, endDate: string) {
  const labels = {
    sessionManualSource: source,
    sessionManualMedium: medium,
    sessionManualCampaignName: campaign,
  };
  return {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'date' }],
    metrics: [{ name: 'sessions' }],
    dimensionFilter: {
      andGroup: {
        expressions: Object.entries(labels).map(([fieldName, value]) => ({
          filter: {
            fieldName,
            stringFilter: { matchType: 'EXACT', value, caseSensitive: true },
          },
        })),
      },
    },
    keepEmptyRows: true,
  };
}

interface Report {
  metadata?: {
    timeZone?: string;
    subjectToThresholding?: boolean;
    dataLossFromOtherRow?: boolean;
    samplingMetadatas?: unknown[];
  };
  rows?: {
    dimensionValues: { value: string }[];
    metricValues: { value: string }[];
  }[];
  rowCount?: number;
}
function dailySessions(
  { metadata, rows, rowCount }: Report,
  start: string,
  end: string,
) {
  const count = (Date.parse(end) - Date.parse(start)) / dayMs + 1;
  if (
    !rows ||
    metadata?.timeZone !== 'Europe/Paris' ||
    metadata.subjectToThresholding ||
    metadata.dataLossFromOtherRow ||
    metadata.samplingMetadatas?.length ||
    rowCount !== count ||
    rows.length !== count
  )
    throw Error('Incomplete report');
  const seen = new Set<string>();
  return rows.map(({ dimensionValues, metricValues }) => {
    const date = dimensionValues[0].value.replace(
      /^(\d{4})(\d\d)(\d\d)$/,
      '$1-$2-$3',
    );
    const value = metricValues[0].value;
    if (
      !validDay(date) ||
      date < start ||
      date > end ||
      seen.has(date) ||
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(Number(value))
    )
      throw Error('Invalid measurement');
    seen.add(date);
    return { date, sessions: Number(value) };
  });
}

export function instagramReport(
  env: NodeJS.ProcessEnv,
  send = fetch,
): RequestHandler {
  const {
    ADMIN_GA4_PROPERTY_ID: property,
    ADMIN_GA4_CLIENT_EMAIL: email,
    ADMIN_GA4_PRIVATE_KEY: key,
  } = env;
  return async (req, res) => {
    if (!property || !email || !key || !/^[1-9]\d*$/.test(property))
      return res.status(503).json({ code: 'ANALYTICS_DISABLED' });
    const { start, end } = req.query;
    if (!validDay(start) || !validDay(end) || start > end)
      return res.sendStatus(400);
    const options = {
      signal: AbortSignal.timeout(10000),
      method: 'POST',
      redirect: 'error',
    } as const;
    try {
      const assertion = jwt.sign({ scope }, key, {
        algorithm: 'RS256',
        issuer: email,
        audience: tokenUrl,
        expiresIn: 300,
      });
      const auth = await send(tokenUrl, {
        ...options,
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }),
      });
      if (!auth.ok) throw Error('Authentication unavailable');
      const { access_token: token } = await auth.json();
      if (typeof token !== 'string' || !token)
        throw Error('Invalid authentication');
      const response = await send(
        'https://analyticsdata.googleapis.com/v1beta/properties/' +
          property +
          ':runReport',
        {
          ...options,
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(reportBody(start, end)),
        },
      );
      if (!response.ok) throw Error('Report unavailable');
      const days = dailySessions(await response.json(), start, end);
      return res.json({
        source,
        medium,
        campaign,
        collectedAt: new Date().toISOString(),
        days,
      });
    } catch {
      return res.status(503).json({ code: 'REPORT_UNAVAILABLE' });
    }
  };
}
