// Beyond the last headland, keep travelling east and eventually
// the same shore comes up in the east. No steering or speed change.
// The snowfield and the sea are level across the join. The moor under
// the transmitters makes its own ground forever, so leave it alone.
import { smooth } from './math';

const RADIUS = 10000;
const FALL = -265;

export function offset(x: number) {
  return x >= -RADIUS && x < RADIUS ? 0 : -Math.floor((x + RADIUS) / (RADIUS * 2)) * (RADIUS * 2);
}

export class Horizon {
  dx = 0;
  dy = 0;
  dz = 0;
  haze = 0;
  cloud = 0;
  private returning = 0;

  step(dt: number, x: number, y: number, z: number, openBelow = -1e6) {
    this.dx = y < openBelow ? 0 : offset(x);
    this.dz = y < openBelow ? 0 : offset(z);
    this.dy = y < FALL ? 1100 : 0;
    this.haze = smooth(8650, RADIUS, Math.max(Math.abs(x + this.dx), Math.abs(z + this.dz)))
      * smooth(openBelow - 12, openBelow + 34, y);
    // If someone actually gets beneath the world, give them a long
    // fall through cloud and let them fly out over the same spot.
    this.returning = this.dy ? 1 : Math.max(0, this.returning - dt / 1.65);
    this.cloud = Math.max(smooth(-152, FALL + 9, y), smooth(0, 1, this.returning));
    return this.dx !== 0 || this.dy !== 0 || this.dz !== 0;
  }
}
