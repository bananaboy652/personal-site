/* Notes left from inside the world on a preview deployment, read back from the private Blob store
 * they are kept in (app/api/world-notes): for whoever is acting on one without the preview open,
 * such as the agent Hoplite starts on each note (see AGENTS.md).
 *
 *   node scripts/world-notes.mjs list            the ids of the notes kept, oldest first
 *   node scripts/world-notes.mjs get ID [ID...]  each note and its picture, into .world-notes/ (ID.json, ID.png)
 *
 * It needs the store's read-write token: WORLD_NOTES_BLOB_TOKEN (a Hoplite project variable), or
 * BLOB_READ_WRITE_TOKEN in .env.local (as `vercel env pull` writes it).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { get, list } from '@vercel/blob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = resolve(ROOT, '.world-notes');
const ID = /^\d{8}T\d{6}-[a-z0-9]{3,8}$/;

try {
  process.loadEnvFile(resolve(ROOT, '.env.local'));
} catch {
  /* there is none */
}
const token = process.env.WORLD_NOTES_BLOB_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;

/** One thing from the store, or null if it is not there. */
async function read(pathname) {
  const r = await get(pathname, { access: 'private', token, useCache: false });
  return r?.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
}

const [what, ...ids] = process.argv.slice(2);
if (what !== 'list' && !(what === 'get' && ids.length)) {
  console.error('node scripts/world-notes.mjs list | get ID [ID...]');
  process.exit(1);
}
if (!token) {
  console.error("No token for the notes store: set WORLD_NOTES_BLOB_TOKEN to the world-notes store's read-write token.");
  process.exit(1);
}

try {
  if (what === 'list') {
    const found = [];
    let cursor;
    do {
      const page = await list({ prefix: 'notes/', cursor, token });
      for (const b of page.blobs) if (b.pathname.endsWith('.json')) found.push(b.pathname.slice('notes/'.length, -'.json'.length));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    console.log(found.sort().join('\n'));
  } else {
    await mkdir(DIR, { recursive: true });
    for (const id of ids) {
      const note = ID.test(id) ? await read(`notes/${id}.json`) : null;
      if (!note) {
        console.error(`${id}: no such note`);
        process.exitCode = 1;
        continue;
      }
      await writeFile(resolve(DIR, `${id}.json`), note);
      const shot = await read(`notes/${id}.png`);
      if (shot) await writeFile(resolve(DIR, `${id}.png`), shot);
      console.log(`.world-notes/${id}.json${shot ? ` .world-notes/${id}.png` : ' (no picture)'}`);
    }
  }
} catch (e) {
  console.error(`The notes store would not answer: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
