import { buildPayuPaymentPayload } from './_lib.js';

function getRequestOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173';
  return `${proto}://${host}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const origin = getRequestOrigin(req);
    const payload = buildPayuPaymentPayload(body, origin, process.env);
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to initialize PayU payment.',
      code: err.code || 'INTERNAL_ERROR',
    });
  }
}
