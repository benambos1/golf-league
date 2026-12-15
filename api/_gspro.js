// Parses the scoring lines from GSPro's own log (output_log.txt / Player.log) into
// final hole scores per GSPro player slot. GSPro has no score API; its log is the only
// live source. Players are numbered 0, 1, 2… in the order they were entered in GSPro,
// and holes are 0-based in the log (we return 1-based).
// Rules (matching how GSPro's scorecard counts):
//  - "ActivePlayer: P  currentHole: H  strokes: K  Previous Score: S": running score is S + K.
//  - After "Hole out" or a gimme, the next score line is that player's final for the hole.
//  - strokes < 0 means strokes were taken back (mulligan or pick-up): the hole reopens.
//  - A player moving on to another hole without holing out (picked up / max score) keeps
//    their last score as final.
//  - In team modes GSPro copies the team score to partners ("Updating teammate score").
const STATE = /ActivePlayer:\s*(\d+)\s+currentHole:\s*(\d+)\s+strokes:\s*(-?\d+)\s+Previous Score:\s*(-?\d+)/;
const COURSE = /^Selected Course:\s*(\S+)/;
const TEAMMATE = /Updating teammate score: player\s*(\d+)/;

export const RELEVANT = /ActivePlayer:|Selected Course:|Hole out|Gimmie distance|AllPlayersHoledOut|Round Is Complete|End Round Button Click|Updating teammate score|Skipping hole|counted on wrong hole/;

export function parseRounds(text) {
  const rounds = [];
  let r = null, pending = false, wrongHole = false;
  const start = course => { r = { course, scores: {}, live: {}, final: {}, holeOf: {}, team: false, complete: false, ended: false }; rounds.push(r); pending = false; };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    let m;
    if ((m = COURSE.exec(line))) { start(m[1]); continue; }
    if (!r) start(null);
    if (/Hole out/.test(line) || /within Gimmie distance/.test(line)) { pending = true; continue; }
    if (TEAMMATE.test(line)) { r.team = true; continue; }
    if (/counted on wrong hole/.test(line)) { wrongHole = true; continue; }
    if (/Round Is Complete/.test(line)) { r.complete = true; settleAll(r); continue; }
    if (/End Round Button Click/.test(line)) { r.ended = true; continue; }
    if (!(m = STATE.exec(line))) continue;
    const p = +m[1], h = +m[2] + 1, k = +m[3], s = +m[4] + k, key = p + ':' + h;   // running score = previous + strokes just added
    if (wrongHole && k === 0) { wrongHole = false; continue; }   // GSPro's own correction line
    wrongHole = false;
    // left the previous hole without holing out: that score stands
    const prevHole = r.holeOf[p];
    if (prevHole != null && prevHole !== h) { const pk = p + ':' + prevHole; if (!(pk in r.final) && pk in r.live) { r.final[pk] = r.live[pk]; (r.order ||= []).push(pk); } }
    r.holeOf[p] = h;
    if (k < 0) { delete r.final[key]; r.live[key] = s; pending = false; continue; }
    r.live[key] = s;
    if (pending) { r.final[key] = s; (r.order ||= []).push(key); pending = false; }
    // After a hole is final, a higher count with no new shot is GSPro's concede stroke on a
    // picked-up hole. In team modes the later lines are only copies to partners, so ignore them.
    else if (key in r.final && s > r.final[key] && !r.team) r.final[key] = s;
  }
  return rounds.map(x => ({ course: x.course, complete: x.complete, ended: x.ended, team: x.team, order: x.order,
    // seq: order the holes were finished in (a team takes its score from whoever finished first)
    holes: Object.entries(x.final).map(([k, v]) => { const [p, h] = k.split(':').map(Number); const i = (x.order || []).lastIndexOf(k); return { player: p, hole: h, score: v, seq: i < 0 ? 1e9 : i }; })
      .sort((a, b) => a.hole - b.hole || a.player - b.player) }));
}
function settleAll(r) { for (const [p, h] of Object.entries(r.holeOf)) { const k = p + ':' + h; if (!(k in r.final) && k in r.live) { r.final[k] = r.live[k]; (r.order ||= []).push(k); } } }

/* Put a parsed round into a match. link.slots[i] says where GSPro player i goes:
   "t2" = team C's score, "t0.1" = team A's second golfer (best ball), "" = not in this match.
   Holes are merged in, so a restarted connector or GSPro never wipes earlier holes.
   Returns true if anything changed. */
export function applyRound(m, link, round) {
  if (!m || !round || !round.holes.length) return false;
  const before = JSON.stringify(m.teams), seen = new Set();
  for (const x of [...round.holes].sort((a, b) => a.seq - b.seq)) {
    const t = /^t(\d+)(?:\.(\d+))?$/.exec((link.slots || [])[x.player] || '');
    if (!t) continue;
    const team = m.teams[+t[1]]; if (!team) continue;
    const target = t[2] != null ? team.players[+t[2]] : team;
    if (!target) continue;
    const k = t[0] + '|' + x.hole;
    if (seen.has(k)) continue;               // a partner's copy of the same team hole
    seen.add(k);
    (target.holes ||= {})[x.hole] = x.score;
  }
  for (const team of m.teams) {
    for (const p of team.players) if (p.holes && Object.keys(p.holes).length) p.gross = Object.values(p.holes).reduce((a, b) => a + b, 0);
    if (team.holes && Object.keys(team.holes).length) team.gross = Object.values(team.holes).reduce((a, b) => a + b, 0);
  }
  return JSON.stringify(m.teams) !== before;
}
