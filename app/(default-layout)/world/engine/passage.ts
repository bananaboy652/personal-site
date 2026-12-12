import type { Engine } from './engine';
import { rad } from './math';
import { Plane } from './plane';

// Approach over open ground, with enough air below to finish a roll.
const FLIGHT: Record<string, [number, number, number, number]> = {
  overlook: [-62, 83, 208, 16],
  switchback: [182, 132, -320, -148],
  relay: [-97, 92, 272, 15],
};

/** Take only the traveller, not a mesh or a reference to the old level. */
export function departure(e: Engine, road: boolean) {
  if (!e.exploring || e.down || e.carried) return null;
  const v = e.explore.vehicle;
  const body = v ?? e.player;
  const speed = Math.hypot(body.vx, body.vz);
  return {
    speed, up: body.vy, seat: e.explore.seat, orbit: e.explore.orbit,
    road: road || v?.o.kind === 'car',
    driving: v?.o.kind === 'car',
    flight: v instanceof Plane ? { pitch: v.pitch, bank: v.bank, power: v.power } : null,
  };
}

export function arrive(e: Engine, from: ReturnType<typeof departure>) {
  const level = e.level;
  const walk = level?.walk;
  if (!level || !walk) return;
  // Read at the far end: a pedal released in the dark must stay released.
  const held = { ...e.controls };
  if (!e.enterExplore() || !from) return;
  const p = e.player;
  const road = from.road && walk.road;
  if (road) p.place(...road.pos, road.yaw);
  const car = from.driving && road && walk.vehicles?.find((v) => v.o.kind === 'car');
  const plane = from.flight && walk.vehicles?.find((v) => v instanceof Plane);
  if (plane && from.flight && plane instanceof Plane) {
    const [x, y, z, yaw] = FLIGHT[level.id];
    plane.arrive(x, y, z, yaw, from.speed, from.up, from.flight);
    e.board(plane);
  } else if (car && road) {
    car.place(...road.pos, road.yaw);
    car.speed = from.speed;
    e.board(car);
  } else {
    p.vx = Math.sin(rad(p.yaw)) * from.speed;
    p.vz = -Math.cos(rad(p.yaw)) * from.speed;
    p.vy = from.up;
  }
  // No flight from the title camera, second set of hints or tap to start the motor.
  Object.assign(e.controls, held, { reel: false, dash: false, horn: false });
  Object.assign(e.explore, { seat: from.seat, orbit: from.orbit, hint: 0, t: 1 });
  if (e.settings.motion && !from.road) e.flash(0.12, 0.24, 0.26);
}
