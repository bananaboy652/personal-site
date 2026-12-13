// The plateau and the shore are drawn in separate frames. The same line
// runs through both, measured east from the valley's survey origin. Each
// joint between the frames is inside a snow shed. Measure the eye, not
// the locomotive, so the rear coach, a runner and a free jump all agree.
import { RUN_IN, RUN_OUT, STOP_T } from './town';

export const EAST = RUN_OUT - 45;
export const WEST = RUN_IN - 16;
export const MOUTH = 480;
export const SPAN = 240;
export const SECTIONS = 6;
export const HEADLAND = MOUTH + SPAN * SECTIONS;
export const PIER = 1152;
export const FIRST = MOUTH - 120;
export const LAST = HEADLAND + 120;
// A stopped train leaves the crossing and the whole rear step clear.
export const PIER_NOSE = PIER + 82;
export const PIER_STOP = EAST + PIER_NOSE - FIRST;
// From the bench, leave enough time to see the headlamps reach
// the crossing before the diesel comes level with the shelter.
export const APPROACH = PIER_STOP - 106;
export const CIRCUIT = EAST - WEST + LAST - FIRST;
const TURN = WEST - 94; // put the nose in the west bore before it enters the valley
export const END = TURN + CIRCUIT;

export function lineAt(t: number, sea: boolean) {
  if (!sea) return t - STOP_T;
  return t - EAST + FIRST + (t < 0 ? CIRCUIT : 0);
}

export function inFrame(t: number, sea: boolean) {
  if (!sea) return t >= TURN && t <= EAST + 110;
  const x = lineAt(t, true);
  return x > FIRST - 122 && x < LAST + 224;
}

// Give each portal four metres of overlap in either direction. Stopping,
// turning round on the spot or taking a short step back cannot swap the
// scenery twice. No camera cuts and no change to velocity or heading.
export function crossing(x: number, y: number, z: number, sea: boolean) {
  if (Math.abs(z) > 3.29 || y < -1.3 || y > 6.4) return null;
  const east = EAST - STOP_T, west = WEST - STOP_T;
  const byEast = sea ? FIRST - x : x - east;
  const byWest = sea ? x - LAST : west - x;
  if (byEast >= 4 && byEast < 32) return sea ? east - FIRST : FIRST - east;
  if (byWest >= 4 && byWest < 32) return sea ? west - LAST : LAST - west;
  return null;
}

// Repeating rib spacing is shared by the galleries and both bores.
// Visible maintenance lights are offset from the crown of the train.
export const PORTAL = 6.64;

/** A driver needs just under 350 metres to stop from 29 m/s. If
 * someone puts up the flag too late they get the following service.
 * Keep using the same stop through acceleration on the far side. */
export class RequestStop {
  raised = false;
  accepted = false;

  signal() {
    this.raised = true;
  }

  clear() {
    this.accepted = this.raised = false;
  }

  station(t: number) {
    const left = PIER_STOP - t;
    if (this.raised && left > 360 && left <= 440) this.accepted = true;
    if (!this.accepted) return STOP_T;
    if (left <= 0) this.raised = false;
    if (left < -480 || left > 441) this.clear();
    return this.accepted ? PIER_STOP : STOP_T;
  }

  /** Only after a passenger has let time pass on the bench. */
  wait(tr: { t: number }) {
    if (!this.raised || (this.accepted && tr.t >= APPROACH)) return;
    tr.t = APPROACH;
    this.accepted = true;
  }
}
