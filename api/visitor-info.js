export default function handler(req, res) {
  const decodeHeader = (val) => {
    if (!val || typeof val !== 'string') return '';
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  };

  const forwarded = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '';
  const ip = String(forwarded).split(',')[0].trim();

  const city = decodeHeader(req.headers['x-vercel-ip-city']);
  const region = decodeHeader(req.headers['x-vercel-ip-country-region']);
  const country = decodeHeader(req.headers['x-vercel-ip-country']);
  const latitude = req.headers['x-vercel-ip-latitude'] ? Number(req.headers['x-vercel-ip-latitude']) : null;
  const longitude = req.headers['x-vercel-ip-longitude'] ? Number(req.headers['x-vercel-ip-longitude']) : null;
  const timezone = decodeHeader(req.headers['x-vercel-ip-timezone']);

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(200).json({
    ip,
    city,
    region,
    country,
    latitude: Number.isFinite(latitude) ? latitude : null,
    longitude: Number.isFinite(longitude) ? longitude : null,
    timezone,
    source: city || country ? 'vercel-edge-geo' : 'none',
  });
}
