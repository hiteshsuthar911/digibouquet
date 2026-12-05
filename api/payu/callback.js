import { buildCallbackRedirectPath } from './_lib.js';

export default async function handler(req, res) {
  let payload = req.body;
  if (typeof payload === 'string') {
    payload = Object.fromEntries(new URLSearchParams(payload));
  }
  if (!payload || Object.keys(payload).length === 0) {
    payload = req.query || {};
  }

  const redirectPath = buildCallbackRedirectPath(payload, process.env);
  res.setHeader('Location', redirectPath);
  return res.status(302).end();
}
