// The long aisle has two sides, with wired glass between them.
// Either can be reached from the machine room. One leads back to
// the other but neither has a corner in it.
import type { V3 } from '../../engine/builder';
import { Survey } from '../../engine/cable';
import { HALF } from '../../engine/tailrace';
import { Updraft } from '../../engine/thermal';
import { EXCHANGE } from './land';

export const X = EXCHANGE.x - 35, Y = EXCHANGE.y, Z = EXCHANGE.z + 17.5;
export const room = (x: number, y: number, z: number): V3 => [X + x, Y + y, Z + z];
export const CONDUIT = new Survey(X, Y, Z - 22 - HALF, 0, 1);
export const MID = 49;
export const END = 76;
export const turn = (x: number, z: number): [number, number] => [2 * X - x, 2 * (Z + MID) - z];

export function inAisle(x: number, y: number, z: number) {
  return Math.abs(x - X) < 12 && y > Y - 0.4 && y < Y + 6.05 && z - Z > 22 && z - Z < END;
}

export function throughAisle(x: number, y: number, z: number) {
  return inAisle(x, y, z) && z > Z + MID && z < Z + MID + 13;
}

export const shafts = [
  new Updraft(...room(-17, 0, 10), 8.92, 130, 23, 23),
  new Updraft(...room(17, 0, 10), 8.92, 143, 26, 32),
];
