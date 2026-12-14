// POST /api/auth with header x-admin-pass -> 200 if it matches ADMIN_PASSWORD, else 401
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const pass = process.env.ADMIN_PASSWORD || process.env.ADMIN_PIN;
  if (pass && req.headers['x-admin-pass'] === pass) return res.status(200).json({ ok: true });
  return res.status(401).json({ error: 'Wrong password' });
}
