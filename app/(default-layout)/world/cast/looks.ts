// Character appearance presets. WORN is the default; ANSWERED is the alternate
// preset triggered in-session by people.ts.
import type { Look } from '../engine/figure';
import { HUMAN } from './human';
import { VISITOR } from './visitor';
import { WILL } from './will';

export const LOOKS: Look[] = [...WILL, ...HUMAN, ...VISITOR];

/** What each character wears on the site. */
const WORN: Record<Look['role'], string> = { will: 'will-h', visitor: 'visitor-a' };
/** What Will turns into when a tower has answered somebody. */
const ANSWERED = 'will-c';

export const looksFor = (role: Look['role']) => LOOKS.filter((l) => l.role === role);

/** The look a visitor sees on a character. `answered`: a tower has answered somebody on this visit. */
export function usualLook(role: Look['role'], answered = false): Look {
  const all = looksFor(role);
  const id = role === 'will' && answered ? ANSWERED : WORN[role];
  return all.find((l) => l.id === id) ?? all[0];
}

const KEY = 'world.look.visitor';

/** The look the visitor's own character is wearing: the one chosen from the debug menu, or else the usual one. */
export function chosenLook(): Look {
  const usual = usualLook('visitor');
  try {
    // A choice is kept along with what was usual when it was made, and lapses when that changes:
    // whoever tried the looks on last month still sees this month's.
    const [id, then] = (window.localStorage.getItem(KEY) ?? '').split(' ');
    return (then === usual.id && looksFor('visitor').find((l) => l.id === id)) || usual;
  } catch {
    return usual;
  }
}

/** Choose a look for the visitor's own character (the debug menu). */
export function chooseLook(id: string) {
  try {
    window.localStorage.setItem(KEY, `${id} ${usualLook('visitor').id}`);
  } catch {
    /* private window, or storage turned off: it lasts until the page is left */
  }
}
