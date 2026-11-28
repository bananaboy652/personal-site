// Who is who, and how each of them looks. A character can have several looks
// to choose between. WORN names the one a visitor sees; another can be chosen
// from the debug menu, which is remembered in this browser only.
import type { Look } from '../engine/figure';
import { HUMAN } from './human';
import { VISITOR } from './visitor';
import { WILL } from './will';

// (Will's: three of his sona, then him as a person. What he wears is one thing for all of them: outfit.ts.)
export const LOOKS: Look[] = [...WILL, ...HUMAN, ...VISITOR];

/** What each character wears on the site. To change Will's outfit for everybody, change it here. */
const WORN: Record<Look['role'], string> = { will: 'will-c', visitor: 'visitor-a' };

export const looksFor = (role: Look['role']) => LOOKS.filter((l) => l.role === role);

/** The look a visitor sees on a character. */
export function usualLook(role: Look['role']): Look {
  const all = looksFor(role);
  return all.find((l) => l.id === WORN[role]) ?? all[0];
}

const key = (role: Look['role']) => `world.look.${role}`;

/** The look a character is wearing: the one chosen from the debug menu, or else the usual one. */
export function chosenLook(role: Look['role']): Look {
  const usual = usualLook(role);
  try {
    // A choice is kept along with what was usual when it was made, and lapses when that changes:
    // whoever tried the looks on last month still sees this month's.
    const [id, then] = (window.localStorage.getItem(key(role)) ?? '').split(' ');
    return (then === usual.id && looksFor(role).find((l) => l.id === id)) || usual;
  } catch {
    return usual;
  }
}

/** Choose a look for a character (the debug menu). */
export function chooseLook(role: Look['role'], id: string) {
  try {
    window.localStorage.setItem(key(role), `${id} ${usualLook(role).id}`);
  } catch {
    /* private window, or storage turned off: it lasts until the page is left */
  }
}
