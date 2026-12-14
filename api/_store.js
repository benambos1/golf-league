// League-free state storage in Vercel Blob. Each save is a new file (no CDN staleness);
// the newest file is the current state. The last KEEP saves are kept as history.
import { put, list, del } from '@vercel/blob';

const PREFIX = 'state/';
const KEEP = 50;

export async function versions() {
  const all = [];
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    all.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return all.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
}

export async function readLatest() {
  const [latest] = await versions();
  if (!latest) return null;
  const r = await fetch(latest.url);
  if (!r.ok) throw new Error('blob fetch ' + r.status);
  return r.json();                       // { rev, state, savedAt }
}

export async function write(doc) {
  await put(PREFIX + 'state.json', JSON.stringify(doc), { access: 'public', addRandomSuffix: true, contentType: 'application/json' });
  const old = (await versions()).slice(KEEP);
  if (old.length) await del(old.map(b => b.url));
}
