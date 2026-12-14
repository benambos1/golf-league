// Old storage from before the redesign (read-only now).
// GET /api/league returns the last league published by the old app. The new app reads it
// once, converts it, and from then on everything is saved through /api/state.
import { list } from '@vercel/blob';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'This league moved to /api/state' }); }
  try {
    const all = [];
    let cursor;
    do { const r = await list({ prefix: 'league/', cursor, limit: 1000 }); all.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
    all.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
    if (!all[0]) return res.status(404).json({ error: 'nothing published' });
    const r = await fetch(all[0].url);
    res.setHeader('Content-Type', 'application/json');
    return res.status(200).send(await r.text());
  } catch (e) { console.error(e); return res.status(500).json({ error: 'server error' }); }
}
