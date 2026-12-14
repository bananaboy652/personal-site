// What the world remembers between visits: whether you turned the sound on,
// and any small things a world wants to keep for itself. Kept in the browser;
// if storage is blocked it simply forgets.
const KEY = 'world.v1';

interface Saved {
  /** the visitor has switched the sound on (kept under `heard`: an older `sound` flag, which was on
   *  unless switched off and was written along with anything else that was saved, is not read) */
  sound: boolean;
  station?: 0 | 1 | 2;
  /** by world: things it has asked to be remembered */
  notes: Record<string, string[]>;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

function read(): Saved {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<Saved>) : {};
    const notes: Record<string, string[]> = {};
    if (v.notes && typeof v.notes === 'object') for (const [world, list] of Object.entries(v.notes)) notes[world] = strings(list);
    // (sound is off until somebody has switched it on)
    return { sound: (v as { heard?: unknown }).heard === true, station: v.station === 0 || v.station === 2 ? v.station : 1, notes };
  } catch {
    return { sound: false, notes: {} };
  }
}

function write(v: Saved) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ heard: v.sound, station: v.station, notes: v.notes }));
  } catch {
    /* private window, or storage turned off */
  }
}

export const store = {
  get sound() {
    return read().sound;
  },
  set sound(on: boolean) {
    write({ ...read(), sound: on });
  },
  get station() {
    return read().station ?? 1;
  },
  set station(station: 0 | 1 | 2) {
    write({ ...read(), station });
  },
  /** The small things a world has asked to have remembered (a round finished, something found). */
  notes(world: string): string[] {
    return read().notes[world] ?? [];
  },
  /** Remember something for a world. It is that world's business what the words mean. */
  note(world: string, what: string) {
    const v = read();
    const have = v.notes[world] ?? [];
    if (have.includes(what)) return;
    v.notes[world] = [...have, what];
    write(v);
  },
  /** Remember one thing of a kind in place of whatever was kept of that kind before: a best time, say
   *  (`kind` "best:", `what` the seconds). Everything else the world has kept is left as it was. */
  swap(world: string, kind: string, what: string) {
    const v = read();
    v.notes[world] = [...(v.notes[world] ?? []).filter((s) => !s.startsWith(kind)), kind + what];
    write(v);
  },
  /** How many things the worlds have kept between them. */
  get kept() {
    return Object.values(read().notes).reduce((n, list) => n + list.length, 0);
  },
  /** Forget everything the worlds have kept. */
  forget() {
    write({ ...read(), notes: {} });
  },
  /** Something that is only worth saying once (a hint, say) has been said in this tab already. */
  seen(what: string) {
    try {
      return (window.sessionStorage.getItem('world.seen') ?? '').split(',').includes(what);
    } catch {
      return false;
    }
  },
  markSeen(what: string) {
    try {
      const have = (window.sessionStorage.getItem('world.seen') ?? '').split(',').filter(Boolean);
      if (!have.includes(what)) window.sessionStorage.setItem('world.seen', [...have, what].join(','));
    } catch {
      /* ignore */
    }
  },
};
