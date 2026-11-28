// Where notes left from inside the world are kept (see world/notes.ts in the
// default layout): the words, where the view was, and a picture of the frame.
//
// They are taken in development and on preview deployments, which only the
// site's owner can open, and never on the live site: there this address does
// not exist. In development they are files in a folder beside the site; on a
// preview they go to a private Vercel Blob store ("world-notes", connected to
// the preview and development environments only).
//
// Reading them back is for whoever is fixing what they are about:
//   GET /api/world-notes?list            the ids of the notes that are kept, oldest first
//   GET /api/world-notes?id=ID           one note, as JSON
//   GET /api/world-notes?id=ID&shot      its picture, a PNG
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { get, list, put } from '@vercel/blob';

export const dynamic = 'force-dynamic';

/** Somewhere notes can be put and read back from. */
interface Shelf {
  put(id: string, note: string, shot: Uint8Array | null): Promise<void>;
  list(): Promise<string[]>;
  note(id: string): Promise<string | null>;
  shot(id: string): Promise<Uint8Array | null>;
}

/** In development: a folder beside the site (it is not committed). */
const DIR = path.join(process.cwd(), '.world-notes');
const disk: Shelf = {
  async put(id, note, shot) {
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(path.join(DIR, `${id}.json`), note);
    if (shot) await fs.writeFile(path.join(DIR, `${id}.png`), shot);
  },
  async list() {
    const names = await fs.readdir(DIR).catch(() => [] as string[]);
    return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).sort();
  },
  note: (id) => fs.readFile(path.join(DIR, `${id}.json`), 'utf8').catch(() => null),
  shot: (id) => fs.readFile(path.join(DIR, `${id}.png`)).catch(() => null),
};

/** On a preview deployment: a private Blob store. (Every write and every listing is counted against a
 *  small monthly allowance on a free plan, so nothing here lists the store unless it is asked to.) */
const blob: Shelf = {
  async put(id, note, shot) {
    // (the picture first, so that a note that can be listed always has its picture)
    if (shot) await put(`notes/${id}.png`, Buffer.from(shot), { access: 'private', allowOverwrite: true, contentType: 'image/png' });
    await put(`notes/${id}.json`, note, { access: 'private', allowOverwrite: true, contentType: 'application/json' });
  },
  async list() {
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: 'notes/', cursor });
      for (const b of page.blobs) if (b.pathname.endsWith('.json')) ids.push(b.pathname.slice('notes/'.length, -'.json'.length));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return ids.sort();
  },
  async note(id) {
    const r = await get(`notes/${id}.json`, { access: 'private', useCache: false });
    return r?.stream ? new Response(r.stream).text() : null;
  },
  async shot(id) {
    const r = await get(`notes/${id}.png`, { access: 'private', useCache: false });
    return r?.stream ? new Uint8Array(await new Response(r.stream).arrayBuffer()) : null;
  },
};

/** Whether notes are taken here at all. */
const taken = () => process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview';

/** Where they go: the folder in development, the store on a preview (if it has been given one). */
const shelf = (): Shelf | null => (process.env.NODE_ENV === 'development' ? disk : process.env.BLOB_READ_WRITE_TOKEN ? blob : null);

const ID = /^\d{8}T\d{6}-[a-z0-9]{3,8}$/;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const gone = () => new Response(null, { status: 404 });
const no = (status: number, why: string) => Response.json({ ok: false, why }, { status });

export async function GET(request: Request) {
  if (!taken()) return gone();
  const s = shelf();
  if (!s) return Response.json({ on: false, why: 'nowhere to keep notes yet' });
  const q = new URL(request.url).searchParams;
  const id = q.get('id');
  // (asked on its own, it only says that notes are taken: the browser asks this before it sends one.
  // The list is given when it is asked for.)
  if (!id) return Response.json(q.has('list') ? { on: true, notes: await s.list() } : { on: true });
  if (!ID.test(id)) return gone();
  if (q.has('shot')) {
    const shot = await s.shot(id);
    return shot ? new Response(shot, { headers: { 'content-type': 'image/png', 'cache-control': 'no-store' } }) : gone();
  }
  const note = await s.note(id);
  return note ? new Response(note, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : gone();
}

export async function POST(request: Request) {
  if (!taken()) return gone();
  const s = shelf();
  if (!s) return no(503, 'nowhere to keep notes yet');
  if (Number(request.headers.get('content-length') ?? 0) > 4_000_000) return no(413, 'too big');
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return no(400, 'not a form');
  }
  const raw = form.get('note');
  if (typeof raw !== 'string' || raw.length > 40_000) return no(400, 'no note');
  let note: Record<string, unknown>;
  try {
    note = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return no(400, 'note is not JSON');
  }
  if (!note || typeof note !== 'object' || typeof note.id !== 'string' || !ID.test(note.id) || typeof note.text !== 'string' || !note.text.trim()) return no(400, 'not a note');
  const file = form.get('shot');
  let shot: Uint8Array | null = null;
  if (file instanceof Blob) {
    if (file.size > 3_500_000) return no(413, 'picture too big');
    shot = new Uint8Array(await file.arrayBuffer());
    if (!PNG.every((b, i) => shot?.[i] === b)) return no(400, 'picture is not a PNG');
  }
  await s.put(note.id, JSON.stringify({ ...note, text: note.text.slice(0, 4000), got: new Date().toISOString() }, null, 1), shot);
  return Response.json({ ok: true, id: note.id });
}
