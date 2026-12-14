// Shared rules for what a non-admin save may change. Used by api/state.js (and local tests).
// Anyone may: add matches and leagues, enter scores, swap players, finish a match.
// Only admin may: change golfers or settings, change a league, change a finished match, delete anything.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function validShape(s) {
  return s && typeof s === 'object' && s.settings && typeof s.settings === 'object' &&
    Array.isArray(s.golfers) && Array.isArray(s.leagues) && Array.isArray(s.matches);
}

export function nonAdminProblem(cur, next) {
  if (!same(cur.settings, next.settings)) return 'Changing settings needs the admin password';
  if (!same(cur.golfers, next.golfers)) return 'Changing golfers needs the admin password';
  const nl = new Map(next.leagues.map(l => [l.id, l]));
  for (const l of cur.leagues) {
    if (!nl.has(l.id)) return 'Deleting a league needs the admin password';
    if (!same(l, nl.get(l.id))) return 'Changing a league needs the admin password';
  }
  const nm = new Map(next.matches.map(m => [m.id, m]));
  for (const m of cur.matches) {
    if (!nm.has(m.id)) return 'Deleting a match needs the admin password';
    if (m.done && !same(m, nm.get(m.id))) return 'Changing a finished match needs the admin password';
  }
  return null;
}
