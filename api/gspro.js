// POST /api/gspro  (header x-admin-pass)  body { lines: [GSPro log lines for the current round] }
// Sent every few seconds by the GSPro connector on the sim PC. The lines are parsed here into
// hole scores and put into the match linked in Settings (settings.gspro). Nothing is saved
// unless a score changed.
import { readLatest, write } from './_store.js';
import { parseRounds, applyRound } from './_gspro.js';

const PASS = () => process.env.ADMIN_PASSWORD || process.env.ADMIN_PIN;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (!PASS() || req.headers['x-admin-pass'] !== PASS()) return res.status(401).json({ error: 'Wrong admin password' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const lines = Array.isArray(body.lines) ? body.lines : typeof body.lines === 'string' ? [body.lines] : null;
    if (!lines) return res.status(400).json({ error: 'No log lines' });
    const rounds = parseRounds(lines.slice(-20000).map(String).join('\n'));
    const round = [...rounds].reverse().find(r => r.holes.length) || rounds[rounds.length - 1] || null;
    const summary = round ? { course: round.course, players: [...new Set(round.holes.map(h => h.player))].length, holes: round.holes.length } : null;
    const doc = await readLatest();
    if (!doc) return res.status(409).json({ error: 'The site has no data yet. Unlock Settings once first', round: summary });
    const st = doc.state, link = st.settings && st.settings.gspro;
    if (!link || !link.matchId) return res.status(200).json({ ok: true, linked: false, round: summary });
    const m = st.matches.find(x => x.id === link.matchId);
    if (!m) return res.status(200).json({ ok: true, linked: false, reason: 'Linked match was deleted', round: summary });
    if (m.done) return res.status(200).json({ ok: true, linked: false, reason: 'Linked match is already finished', round: summary });
    const changed = applyRound(m, link, round);
    if (changed) {
      link.lastAt = new Date().toISOString();
      if (round.course) link.course = round.course;
      await write({ rev: doc.rev + 1, state: st, savedAt: new Date().toISOString() });
    }
    return res.status(200).json({ ok: true, linked: true, match: m.name || ('Week ' + m.week), changed, round: summary });
  } catch (e) {
    console.error('gspro api error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
