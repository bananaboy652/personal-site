// The same survey is used for the lamps seen from the pass, the bus,
// and the driveable surface. The two crossings are at different heights.
import { lerp, rad, smooth } from '../../engine/math';

// t, n, heading (degrees from +t towards +n), length of handle before / after.
// Successive cubics share a tangent. Mark out the bridge by chainage so
// that the *lower* road can follow the hillside directly under its deck.
type Station = [number, number, number, number, number];
const plan: Station[] = [
  [46.3, 160, 88, 0, 10], [50, 187, 56, 9.5, 9],
  [61, 214, 93, 12, 19], [27, 242, 170, 18, 30],
  [-62, 275, 97, 33, 24], [-15, 318, 7, 28, 37],
  [66, 308, -39, 28, 29], [122, 275, 1, 21, 21],
  [157, 307, 87, 18, 17], [125, 343, 174, 19, 26],
  [66, 308, 225, 22, 23], [12, 274, 180, 19, 39],
  [-15, 318, 105, 19, 18], [-56, 361, 138, 19, 23],
  [-42, 405, 20, 23, 33], [63, 401, 2, 38, 21],
  [98, 429, 86, 15, 15], [76.84, 461.1, 145, 14, 17],
  [45, 495, 82, 16, 29], [110, 566, 90, 43, 0],
];

export const ROAD_HEAD: [number, number][] = [[46.3, 160], [47, 182.5]];
export const FORK: [number, number] = [plan[17][0], plan[17][1]];

function survey() {
  const way = [{ t: plan[0][0], n: plan[0][1], s: 0 }];
  const marks = [0];
  for (let i = 1; i < plan.length; i++) {
    const [t, n, a, , before] = plan[i - 1], [t1, n1, b, after] = plan[i];
    const curve = (x: number, x1: number, axis: (v: number) => number, f: number) => {
      const k = 1 - f;
      return lerp(x, x1, f * f * (3 - 2 * f)) + 3 * f * k * (k * before * axis(rad(a)) - f * after * axis(rad(b)));
    };
    const pieces = Math.ceil((Math.hypot(t1 - t, n1 - n) + before + after) / 4.1);
    for (let j = 1; j <= pieces; j++) {
      const pt = curve(t, t1, Math.cos, j / pieces), pn = curve(n, n1, Math.sin, j / pieces);
      const prev = way[way.length - 1];
      way.push({ t: pt, n: pn, s: prev.s + Math.hypot(pt - prev.t, pn - prev.n) });
    }
    marks.push(way.length - 1);
  }
  return { way, marks };
}

export const { way, marks } = survey();
export const SHED = { begin: marks[14] + 7, end: marks[15] - 9, entrance: marks[14] + 14 };
export const VIADUCT = { begin: marks[4] + 4, end: marks[7] - 4 };

// Approach the valley on a shallow crown. Its two ends run into
// earthworks on the hillside. In between there is sky under the road.
export const roadLift = (s: number) => lerp(0.55, 1.4, Math.min(1, s / 22.5));
export function formation(s: number, ground: number) {
  const fill = ground + roadLift(s);
  if (s < way[marks[3]].s || s > way[marks[8]].s + 34) return fill;
  const left = smooth(way[marks[3]].s, way[marks[5]].s, s);
  const right = smooth(way[marks[8]].s + 34, way[marks[6]].s, s);
  return Math.max(fill, -36.1 + 6.36 * left - 16.5 * (1 - right));
}
