import { defineConfig, loadEnv } from 'vite';
import { buildPayuPaymentPayload, buildCallbackRedirectPath } from './api/payu/_lib.js';

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') };

  return {
    plugins: [
      {
        name: 'digibouquet-payu-dev-api',
        configureServer(server) {
          server.middlewares.use('/api/payu/create-payment', async (req, res) => {
            if (req.method !== 'POST') {
              if (req.method === 'OPTIONS') return sendJson(res, 204, {});
              return sendJson(res, 405, { error: 'Method not allowed' });
            }
            try {
              const raw = await readRawBody(req);
              const body = raw ? JSON.parse(raw) : {};
              const host = req.headers.host || 'localhost:5173';
              const origin = `http://${host}`;
              const payload = buildPayuPaymentPayload(body, origin, env);
              return sendJson(res, 200, payload);
            } catch (err) {
              return sendJson(res, err.status || 500, {
                error: err.message || 'Unable to initialize PayU payment.',
                code: err.code || 'INTERNAL_ERROR',
              });
            }
          });

          server.middlewares.use('/api/payu/callback', async (req, res) => {
            let payload = {};
            if (req.method === 'POST') {
              const raw = await readRawBody(req);
              const ct = String(req.headers['content-type'] || '');
              if (ct.includes('application/json')) {
                try {
                  payload = JSON.parse(raw || '{}');
                } catch {
                  payload = {};
                }
              } else {
                payload = Object.fromEntries(new URLSearchParams(raw));
              }
            } else {
              const url = new URL(req.url || '/', 'http://localhost');
              payload = Object.fromEntries(url.searchParams);
            }

            const redirectPath = buildCallbackRedirectPath(payload, env);
            res.statusCode = 302;
            res.setHeader('Location', redirectPath);
            res.end();
          });
        },
      },
    ],
  };
});
