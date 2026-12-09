/* Notes left from inside the world on a preview deployment, read back from the private Blob store
 * they are kept in (app/api/world-notes): for whoever is acting on one without the preview open,
 * such as the agent Hoplite starts on each note (see AGENTS.md).
 *
 *   node scripts/world-notes.mjs list            the ids of the notes kept, oldest first
 *   node scripts/world-notes.mjs get ID [ID...]  each note and its picture, into .world-notes/ (ID.json, ID.png)
 *
 * It needs the store's read-write token: WORLD_NOTES_BLOB_TOKEN, BLOB_READ_WRITE_TOKEN (e.g. in
 * .env.local as `vercel env pull` writes it), or VERCEL_TOKEN (which reads it from the Vercel project).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { get, list } from '@vercel/blob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = resolve(ROOT, '.world-notes');
const ID = /^\d{8}T\d{6}-[a-z0-9]{3,8}$/;
const VERCEL_PROJECT = process.env.VERCEL_PROJECT || 'personal-site';

try {
  process.loadEnvFile(resolve(ROOT, '.env.local'));
} catch {
  /* there is none */
}

/** Reads the preview Blob store token from Vercel when only VERCEL_TOKEN is set. */
async function tokenFromVercel(vercelToken) {
  const headers = { authorization: `Bearer ${vercelToken}` };
  const listRes = await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(VERCEL_PROJECT)}/env`, { headers });
  if (!listRes.ok) throw new Error(`Vercel env list answered ${listRes.status}`);
  const { envs = [] } = await listRes.json();
  const entry = envs.find((e) => e.key === 'BLOB_READ_WRITE_TOKEN' && e.target?.includes('preview'))
    || envs.find((e) => e.key === 'BLOB_READ_WRITE_TOKEN');
  if (!entry?.id) throw new Error('BLOB_READ_WRITE_TOKEN is not set on the Vercel project');
  const valRes = await fetch(`https://api.vercel.com/v1/projects/${encodeURIComponent(VERCEL_PROJECT)}/env/${entry.id}`, { headers });
  if (!valRes.ok) throw new Error(`Vercel env read answered ${valRes.status}`);
  const { value } = await valRes.json();
  if (!value) throw new Error('Vercel did not return a value for BLOB_READ_WRITE_TOKEN');
  return value;
}

let token = process.env.WORLD_NOTES_BLOB_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;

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
if (!token && process.env.VERCEL_TOKEN) {
  try {
    token = await tokenFromVercel(process.env.VERCEL_TOKEN);
  } catch (e) {
    console.error(`Could not read the notes store token from Vercel: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
if (!token) {
  console.error("No token for the notes store: set VERCEL_TOKEN or WORLD_NOTES_BLOB_TOKEN.");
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
