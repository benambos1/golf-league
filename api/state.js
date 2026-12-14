// GET  /api/state -> { rev, state }   (404 until the first save)
// PUT  /api/state  body { rev, state }  -> { rev }
//   409 + current { rev, state } if someone saved first (client replays its change)
//   403 if a non-admin change touches admin-only data; 401 on a wrong admin password
import { readLatest, write } from './_store.js';
import { validShape, nonAdminProblem } from './_rules.js';

const isAdmin = req => {
  const pass = process.env.ADMIN_PASSWORD || process.env.ADMIN_PIN;
  return !!pass && req.headers['x-admin-pass'] === pass;
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const doc = await readLatest();
      if (!doc) return res.status(404).json({ error: 'nothing saved yet' });
      return res.status(200).json({ rev: doc.rev, state: doc.state });
    }
    if (req.method === 'PUT') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const next = body?.state;
      if (!validShape(next) || JSON.stringify(next).length > 2_000_000) return res.status(400).json({ error: 'Not a valid save' });
      if (req.headers['x-admin-pass'] && !isAdmin(req)) return res.status(401).json({ error: 'Wrong admin password' });
      const cur = await readLatest();
      const curRev = cur ? cur.rev : 0;
      if (Number(body.rev) !== curRev) return res.status(409).json({ rev: curRev, state: cur?.state });
      if (cur && !isAdmin(req)) {
        const problem = nonAdminProblem(cur.state, next);
        if (problem) return res.status(403).json({ error: problem });
      }
      // The very first save sets up golfers and settings, so it needs the admin password
      if (!cur && !isAdmin(req)) return res.status(403).json({ error: 'Not set up yet. An admin needs to save first' });
      const rev = curRev + 1;
      await write({ rev, state: next, savedAt: new Date().toISOString() });
      return res.status(200).json({ rev });
    }
    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('state api error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
