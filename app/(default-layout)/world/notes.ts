// Notes left from inside the world, for whoever is building it. Press N (by
// thumb: the Note button) and the moment is held still, a picture of the frame
// is taken, and a line opens along the foot of it to say what is wrong. Enter
// keeps the note and the world goes on from where it stopped; Tab, or Enter
// on nothing, drops it. That is all that happens: the mouse stays held, the
// page stays out of the way, nobody is taken out of the world. (Escape drops
// it too, but a browser makes something of Escape before a page hears of it:
// it lets go of the mouse, and leaves a full screen. runtime.ts takes both
// back at the next key, and asks the browsers that will hand Escape over to
// do so. Tab is the key no browser has a use for.)
//
// The line is a real text box, so anything that types for you (dictation) can
// write in it. While it is open the sound is turned down, so that nobody has to
// speak over the music.
//
// A note is the words, the picture, and where the view was (Engine.where). It
// is put away in this browser at once, then sent to the site (app/api/world-
// notes), which keeps it where it can be read back. A note the site would not
// take, or that could not be sent, waits in this browser and goes the next
// time one is kept or the page is opened.
//
// Notes can be left only where the page that mounts the world allows it
// (World.tsx: preview deployments and development; never the live site).
import type { Engine, Where } from './engine/engine';

/** What a note is, apart from its picture. */
export interface Note {
  id: string;
  /** which note this is of the ones left from this browser: "Note 7" */
  n: number;
  /** when, as an ISO date */
  at: string;
  text: string;
  where: Where;
  /** the page it was left from (host, path and query) and the build of the site that was running */
  page: string;
  build: string;
  /** the browser, what draws for it, and the window: width, height, device pixels per CSS pixel */
  agent: string;
  gpu: string;
  screen: number[];
}

interface Kept extends Note {
  shot: Blob | null;
}

const INK = '#edebe6';
const MUTED = '#9999ab';
const EMBER = '#eb7a40';
const MODES: Record<Where['mode'], string> = { page: 'from the page', walk: 'on foot', drive: 'driving', fly: 'flying', lie: 'lying down', sit: 'sitting down', climb: 'climbing', scope: 'at the telescope', free: 'free camera' };

/* ---- what is kept in this browser until it has been sent ---- */

const DB = 'world-notes';
const STORE = 'kept';

function openDb(closed: () => void): Promise<IDBDatabase | null> {
  return new Promise((done) => {
    try {
      const req = window.indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => {
        const db = req.result;
        // (another tab wants to change the store: let go of it, and open it afresh when next needed)
        db.onversionchange = () => {
          db.close();
          closed();
        };
        done(db);
      };
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
}

function run<T>(db: IDBDatabase, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    try {
      const req = work(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
    } catch {
      done(null);
    }
  });
}

export class Notes {
  /** a note is being written: the world is held still, and the keys and the mouse are the note's */
  writing = false;
  /** notes kept in this browser that the site has not got yet, and how many it has taken on this visit */
  waiting = 0;
  sent = 0;
  /** the site is not taking notes (it has nowhere to keep them, or this is not a place for them) */
  refused = false;
  /** something here changed that whoever shows it should re-read */
  onChange: (() => void) | null = null;
  /** a note has just been kept or dropped, and the world goes on (`by`: the key that did it, if a key did) */
  onClosed: ((by: string) => void) | null = null;

  private allowed = false;
  private off = false;
  private build = '';
  private root: HTMLElement | null = null;
  private area!: HTMLTextAreaElement;
  private head!: HTMLElement;
  private foot!: HTMLElement;
  private draft: { where: Where; shot: Promise<Blob | null>; at: Date } | null = null;
  private db: Promise<IDBDatabase | null> | null = null;
  /** what could not be put away in the browser's own store is at least kept until the page is left */
  private loose: Kept[] = [];
  private sending = false;
  /** keys first pressed inside the box (anything still held from the game is not to be typed into it) */
  private pressed = new Set<string>();
  /** the key that closed the box (Enter, Tab, Escape), until it is let go: held a moment too long, it is not also a key of the game's */
  private closedBy = '';
  /** the browser has let go of the mouse, or left a full screen, while this note was open (letGo) */
  private freed = false;
  private undo: (() => void)[] = [];

  constructor(private engine: Engine, private endpoint = '/api/world-notes') {
    try {
      this.off = window.localStorage.getItem('world.notes') === 'off';
    } catch {
      /* storage blocked: they are on */
    }
  }

  /** Notes may be left here. `build` says which build of the site this is. Anything left over from
   *  an earlier visit that was never sent is sent now. */
  allow(build = '') {
    this.allowed = true;
    this.build = build;
    this.engine.hud.canNote = this.on;
    void this.count().then(() => {
      if (this.waiting) void this.flush();
    });
  }

  /** Notes can be left here and are switched on. */
  get on() {
    return this.allowed && !this.off;
  }

  get can() {
    return this.allowed;
  }

  /** Switch them off or on in this browser (the debug menu). */
  setOn(on: boolean) {
    this.off = !on;
    try {
      if (on) window.localStorage.removeItem('world.notes');
      else window.localStorage.setItem('world.notes', 'off');
    } catch {
      /* it lasts until the page is left */
    }
    this.engine.hud.canNote = this.on;
    this.onChange?.();
  }

  /** In a line, for the debug menu: how many have gone and how many wait. */
  get status() {
    const parts = [`${this.sent} sent`];
    if (this.waiting) parts.push(`${this.waiting} waiting in this browser`);
    if (this.refused) parts.push('the site has nowhere to keep them yet');
    return parts.join(' · ');
  }

  /* ---- writing one ---- */

  /** Begin a note about this moment. False if notes are not to be had here, or one is open already. */
  open(): boolean {
    const e = this.engine;
    if (!this.on || this.writing || !e.level) return false;
    const where = e.where();
    // the picture is taken first, before anything of the note's own is up
    const shot = e.capture().catch(() => null);
    this.draft = { where, shot, at: new Date() };
    this.writing = true;
    this.freed = false;
    e.held = true;
    e.audio.ui('open');
    e.audio.hush(true);
    this.show(where);
    this.onChange?.();
    return true;
  }

  /** Keep what has been written (Enter). With nothing written there is nothing to keep. */
  keep() {
    const d = this.draft;
    const text = this.area?.value.trim() ?? '';
    if (!d || !this.writing) return;
    if (!text) return this.drop('Nothing written: no note kept');
    this.close();
    const e = this.engine;
    e.audio.ui('pick');
    const n = this.number();
    const gl = e.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const note: Note = {
      id: `${d.at.toISOString().replace(/[-:.]/g, '').slice(0, 15)}-${Math.random().toString(36).slice(2, 7)}`,
      n,
      at: d.at.toISOString(),
      text: text.slice(0, 4000),
      where: d.where,
      page: `${window.location.host}${window.location.pathname}${window.location.search}`,
      build: this.build,
      agent: window.navigator.userAgent,
      gpu: String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
      screen: [window.innerWidth, window.innerHeight, +(window.devicePixelRatio || 1).toFixed(2)],
    };
    void d.shot
      .then((shot) => this.put({ ...note, shot }))
      .then(() => this.flush(n));
  }

  /** The browser has just let go of the mouse, or left a full screen, in the middle of this note. That
   *  is what a browser does with Escape before any page hears of the key. All the page hears of it is
   *  the key coming up again, and when that is heard the note is dropped, as Escape was asking. Let go
   *  for any other reason (another window coming to the front: whatever types the note, say) no key
   *  comes up, and nothing is dropped. */
  letGo() {
    if (this.writing) this.freed = true;
  }

  /** Drop it (Tab, Escape). `say` is what to tell them, if anything. */
  drop(say = 'Note dropped') {
    if (!this.writing) return;
    this.close();
    this.engine.audio.ui('close');
    if (say) this.engine.hud.toast(say, 1.8);
  }

  private close() {
    this.writing = false;
    this.draft = null;
    const e = this.engine;
    e.held = false;
    e.audio.hush(false);
    if (this.root) this.root.style.display = 'none';
    this.area?.blur();
    this.pressed.clear();
    this.onChange?.();
    this.onClosed?.(this.closedBy);
  }

  /** A key of the game's that is really the tail of a key of the note's: the Enter that kept it, still held. */
  swallows(ev: KeyboardEvent): boolean {
    if (!this.closedBy || ev.key !== this.closedBy) return false;
    if (ev.type === 'keydown' && ev.repeat) return true;
    // (let go, or pressed afresh: it is the game's again)
    this.closedBy = '';
    return false;
  }

  private number() {
    let n = 1;
    try {
      n = (Number(window.localStorage.getItem('world.notes.n')) || 0) + 1;
      window.localStorage.setItem('world.notes.n', String(n));
    } catch {
      n = this.sent + this.waiting + 1;
    }
    return n;
  }

  /* ---- the box ---- */

  private make() {
    const root = document.createElement('div');
    // (part of the world, not of the page: it stays up when the page steps aside for somebody walking about)
    root.setAttribute('data-world', '');
    root.setAttribute('data-world-ui', '');
    root.setAttribute('data-world-note', '');
    // (the same dark panel with a thin light edge and nipped corners that the frame's own boxes have)
    root.style.cssText = [
      'position:fixed', 'left:50%', 'transform:translateX(-50%)', 'z-index:2147483000', 'display:none', 'box-sizing:border-box',
      'width:min(680px,calc(100vw - 24px))', 'padding:9px 12px 8px', 'background:rgba(8,8,13,.96)', 'border:1px solid rgba(204,201,214,.5)',
      `color:${INK}`, 'font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', 'letter-spacing:.02em', 'text-align:left',
      'clip-path:polygon(3px 0,calc(100% - 3px) 0,100% 3px,100% calc(100% - 3px),calc(100% - 3px) 100%,3px 100%,0 calc(100% - 3px),0 3px)',
    ].join(';');
    const head = document.createElement('div');
    head.style.cssText = `display:flex;gap:10px;justify-content:space-between;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:${MUTED};margin-bottom:4px`;
    const area = document.createElement('textarea');
    area.rows = 2;
    area.spellcheck = false;
    area.setAttribute('aria-label', 'Note');
    area.setAttribute('enterkeyhint', 'done');
    area.setAttribute('autocomplete', 'off');
    area.placeholder = 'What is wrong here?';
    area.style.cssText = `display:block;width:100%;box-sizing:border-box;margin:0;padding:2px 0;border:0;outline:0;resize:none;background:transparent;color:${INK};caret-color:${EMBER};font:inherit;font-size:15px;line-height:1.4;max-height:9.8em;overflow-y:auto`;
    const foot = document.createElement('div');
    foot.style.cssText = `display:flex;gap:10px;justify-content:space-between;align-items:center;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:${MUTED};margin-top:4px`;
    root.append(head, area, foot);
    document.body.appendChild(root);
    this.root = root;
    this.area = area;
    this.head = head;
    this.foot = foot;

    const on = <K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K, fn: (ev: HTMLElementEventMap[K]) => void, capture = false) => {
      target.addEventListener(type, fn as EventListener, capture);
      this.undo.push(() => target.removeEventListener(type, fn as EventListener, capture));
    };
    on(area, 'keydown', (ev) => {
      // (nothing typed here is a key of the game's)
      ev.stopPropagation();
      if (ev.isComposing) return;
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        if (ev.repeat) return;
        this.closedBy = 'Enter';
        this.keep();
      } else if (ev.key === 'Escape' || (ev.key === 'Tab' && !ev.altKey && !ev.ctrlKey && !ev.metaKey)) {
        ev.preventDefault();
        if (ev.repeat) return;
        this.closedBy = ev.key;
        this.drop();
      } else if (ev.repeat && !this.pressed.has(ev.code)) {
        // a key that was already down when the box opened (W, held to walk) is not to be typed into it
        ev.preventDefault();
      } else this.pressed.add(ev.code);
    });
    on(area, 'input', () => this.fit());
    // (the Escape a browser kept for itself: see letGo)
    on(window, 'keyup', (ev) => {
      if (!this.writing || !this.freed || ev.key !== 'Escape') return;
      this.closedBy = 'Escape';
      this.drop();
    }, true);
    // the box keeps the keys for as long as it is open, whatever is clicked
    on(area, 'blur', () => {
      if (this.writing) window.setTimeout(() => this.writing && document.hasFocus() && area.focus({ preventScroll: true }), 0);
    });
    const hold = (ev: Event) => {
      if (this.writing && !(ev.target instanceof Node && root.contains(ev.target))) ev.preventDefault();
    };
    on(window, 'mousedown', hold, true);
  }

  private button(label: string, act: () => void) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = `font:inherit;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${INK};background:rgba(204,201,214,.12);border:1px solid rgba(204,201,214,.5);padding:8px 14px;margin:0;cursor:pointer`;
    b.addEventListener('click', act);
    return b;
  }

  private show(where: Where) {
    if (!this.root) this.make();
    const root = this.root as HTMLElement;
    const e = this.engine;
    const touch = e.touch;
    const n = (Number(this.peek()) || 0) + 1;
    this.head.replaceChildren();
    const what = document.createElement('span');
    what.innerHTML = `<b style="color:${EMBER};font-weight:inherit">Note ${n}</b> · ${e.level?.title ?? where.world} · ${MODES[where.mode]}`;
    const taken = document.createElement('span');
    taken.textContent = 'Picture taken';
    this.head.append(what, taken);
    this.foot.replaceChildren();
    if (touch) {
      // by thumb there is no Escape, and Return may only be a new line: two buttons say it
      const hint = document.createElement('span');
      hint.textContent = 'The world is held';
      const keys = document.createElement('span');
      keys.style.cssText = 'display:flex;gap:8px';
      keys.append(this.button('Drop', () => ((this.closedBy = ''), this.drop())), this.button('Keep', () => ((this.closedBy = ''), this.keep())));
      this.foot.append(hint, keys);
    } else {
      const a = document.createElement('span');
      a.innerHTML = `<b style="color:${INK};font-weight:inherit">Enter</b> keeps it · <b style="color:${INK};font-weight:inherit">Tab</b> drops it`;
      const b = document.createElement('span');
      b.textContent = 'The world is held';
      this.foot.append(a, b);
    }
    // along the foot of the frame; by thumb at the top of it, where a keyboard will not cover it
    root.style.top = touch ? 'calc(10px + env(safe-area-inset-top, 0px))' : '';
    root.style.bottom = touch ? '' : 'calc(26px + env(safe-area-inset-bottom, 0px))';
    this.area.style.fontSize = touch ? '16px' : '15px';
    this.area.value = '';
    root.style.display = 'block';
    this.fit();
    this.pressed.clear();
    this.area.focus({ preventScroll: true });
  }

  private fit() {
    const a = this.area;
    a.style.height = 'auto';
    a.style.height = `${a.scrollHeight}px`;
  }

  private peek() {
    try {
      return window.localStorage.getItem('world.notes.n');
    } catch {
      return null;
    }
  }

  /* ---- putting them away, and sending them ---- */

  private store() {
    return (this.db ??= openDb(() => (this.db = null)));
  }

  private async put(note: Kept) {
    const db = await this.store();
    const ok = db ? (await run(db, 'readwrite', (s) => s.put(note))) !== null : false;
    if (!ok) this.loose.push(note);
    await this.count();
  }

  private async all(): Promise<Kept[]> {
    const db = await this.store();
    const kept = db ? (await run<Kept[]>(db, 'readonly', (s) => s.getAll())) ?? [] : [];
    return [...kept, ...this.loose].sort((a, b) => a.at.localeCompare(b.at));
  }

  private async remove(id: string) {
    this.loose = this.loose.filter((n) => n.id !== id);
    const db = await this.store();
    if (db) await run(db, 'readwrite', (s) => s.delete(id));
  }

  private async count() {
    this.waiting = (await this.all()).length;
    this.onChange?.();
  }

  /** Whether the site is taking notes just now: asked before anything as big as a picture is sent to it.
   *  0 it could not be asked, 1 it is, -1 it is not. */
  private async taking(): Promise<number> {
    try {
      const r = await fetch(this.endpoint, { cache: 'no-store' });
      return r.ok && ((await r.json()) as { on?: boolean }).on === true ? 1 : -1;
    } catch {
      return 0;
    }
  }

  /** Send everything that is waiting, oldest first. `just` is the number of the note just kept, to be told about. */
  async flush(just?: number) {
    if (this.sending) return;
    this.sending = true;
    const hud = this.engine.hud;
    const kept = (status: number) => {
      // not taken: it stays here, and so does everything behind it (the reason is given once, not every time)
      const told = this.refused;
      this.refused = status !== 0;
      if (just !== undefined) hud.toast(`Note ${just} kept in this browser${told && status ? '' : status ? ': the site has nowhere to keep notes yet' : ': it could not be sent'}`, told && status ? 1.8 : 3.4);
    };
    try {
      const taking = await this.taking();
      if (taking < 1) return kept(taking);
      for (const note of await this.all()) {
        const { shot, ...rest } = note;
        const body = new FormData();
        body.append('note', JSON.stringify(rest));
        if (shot) body.append('shot', shot, `${note.id}.png`);
        let status = 0;
        try {
          status = (await fetch(this.endpoint, { method: 'POST', body })).status;
        } catch {
          status = 0;
        }
        if (status >= 200 && status < 300) {
          await this.remove(note.id);
          this.sent++;
          this.refused = false;
          if (note.n === just) hud.toast(`Note ${note.n} sent`, 1.8);
          continue;
        }
        // (502: the site kept it but could not pass it on. It waits here like one that could not be sent, and goes again.)
        kept(status === 502 ? 0 : status);
        break;
      }
    } finally {
      this.sending = false;
      await this.count();
    }
  }

  /** Everything that is waiting, as plain text on the clipboard: to be pasted to whoever is to read it.
   *  (Their pictures stay here until they can be sent.) Returns how many. */
  async copy(): Promise<number> {
    const notes = await this.all();
    const lines = [`World notes (${notes.length}), build ${this.build || 'unknown'}`];
    for (const n of notes) lines.push('', `--- Note ${n.n} · ${n.at} · ${n.where.world} · ${n.where.mode}`, n.text, `where ${JSON.stringify(n.where)}`, `page ${n.page}`);
    try {
      await window.navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      return -1;
    }
    return notes.length;
  }

  dispose() {
    if (this.writing) this.close();
    this.undo.forEach((f) => f());
    this.root?.remove();
    this.root = null;
  }
}
