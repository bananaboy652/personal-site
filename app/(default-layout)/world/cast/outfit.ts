// What Will wears, whichever of him is picked: a big slate T-shirt with a star
// on its chest, and big navy cargos. There is one outfit for every look he has
// (his sona's in will.ts, the person in human.ts), so to change his clothes for
// all of them, change them here.
import type { Atlas, Kit, Rect } from '../engine/figure';
import type { RGB } from '../engine/math';
import { type Build, legs, mul, rgb, seat, up } from './body';

export interface Outfit {
  tee: string;
  /** the mark on the shirt's chest: its colour and its shape */
  mark: string;
  markShape: 'heart' | 'star' | 'moon';
  /** the shirt: how long its sleeves are (0..1) and how loose it hangs */
  sleeve: number;
  loose: number;
  cargo: string;
  belt: string;
  /** the casing of the handheld he plays on */
  console: string;
}

export const OUTFIT: Outfit = {
  tee: '#3a4658', mark: '#f0c95a', markShape: 'star',
  sleeve: 1, loose: 1.16,
  cargo: '#2f4a5c', belt: '#1c2c36',
  console: '#3a3142',
};

const MARKS: Record<Outfit['markShape'], string[]> = {
  heart: ['................', '................', '...###....###...', '..#####..#####..', '.##############.', '.##############.', '.##############.', '.##############.', '..############..', '...##########...', '....########....', '.....######.....', '......####......', '.......##.......', '................', '................'],
  star: ['................', '.......##.......', '.......##.......', '......####......', '......####......', '.##############.', '..############..', '...##########...', '....########....', '....########....', '...####..####...', '...###....###...', '..##........##..', '................', '................', '................'],
  moon: ['................', '.....#####......', '...#######......', '..######........', '..#####.........', '.#####..........', '.#####..........', '.#####..........', '.#####..........', '..#####.........', '..######......#.', '...########.###.', '.....########...', '................', '................', '................'],
};

/** Paint the outfit's own scrap of texture, the mark on the shirt. (After body.ts's `patches`.) */
export function paintOutfit(atlas: Atlas, o: Outfit = OUTFIT) {
  const tee = rgb(o.tee);
  const mk = rgb(o.mark);
  atlas.paint('mark', (x, y) => {
    const on = MARKS[o.markShape][y]?.[x] === '#';
    const n = 0.93 + (y % 2) * 0.04;
    return on ? [mk[0], mk[1], mk[2]] : [tee[0] * n, tee[1] * n, tee[2] * n];
  });
}

/** The cargos: the hips and both legs, big, their hems lying in folds on whatever he stands on.
 *  `under` is the colour of what little of him shows below them. */
export function cargos(kit: Kit, b: Build, under: RGB, underUv?: Rect, o: Outfit = OUTFIT) {
  const cloth = kit.atlas.uv('cloth');
  const cargo = rgb(o.cargo);
  seat(kit, b, cargo, 1.22, cloth, rgb(o.belt));
  legs(kit, b, { cloth: cargo, bag: 1.22, clothUv: cloth, pocketUv: kit.atlas.uv('pocket', 0.3), hem: 0.93, slouch: true, fur: under, furUv: underUv });
}

/** The T-shirt, on the chest: cut for a slim build, its hem hanging loose over the cargos, its mark on
 *  the front. (Its sleeves are drawn with the arms: see `sleeves`.) */
export function shirt(kit: Kit, b: Build, o: Outfit = OUTFIT) {
  const tee = rgb(o.tee);
  // (it comes off: see Kit.on)
  const c = kit.on('chest', 'top');
  const L = o.loose;
  const cw = b.shoulder;
  const ch = b.chest;
  c.loft(
    [
      up(-0.075, cw * 0.84 * L, 0.098 * L, mul(tee, 0.78)),
      up(-0.03, cw * 0.82 * L, 0.096 * L, tee),
      up(0.06, cw * 0.76 * L, 0.088 * L, tee),
      up(ch * 0.52, cw * 0.88, 0.096, tee),
      up(ch * 0.75, cw * 1.0, 0.094, tee),
      up(ch * 0.9, cw * 0.72, 0.076, mul(tee, 0.94)),
      up(ch * 0.97, 0.064, 0.058, mul(tee, 0.8)),
    ],
    { sides: 8, uv: kit.atlas.uv('knit'), start: 'flat', end: 'flat', sq: 2.3 },
  );
  // its mark, on the chest
  const mz = -0.098;
  const mw = 0.05;
  c.quad([mw, ch * 0.42, mz], [-mw, ch * 0.42, mz], [-mw, ch * 0.74, mz + 0.004], [mw, ch * 0.74, mz + 0.004], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], kit.atlas.uv('mark', 0.2));
}

/** What body.ts's `arms` needs to know to put the shirt's sleeves on them. */
export const sleeves = (kit: Kit, o: Outfit = OUTFIT) => ({ sleeve: o.sleeve, cloth: rgb(o.tee), loose: 1.08 * o.loose, knit: kit.atlas.uv('knit') });
