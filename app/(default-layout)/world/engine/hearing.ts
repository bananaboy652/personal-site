// Work in the listener's frame, including head tilt and banking.
import type { Camera, Vector3 } from 'three';

export type Point = Pick<Vector3, 'x' | 'y' | 'z'>;

export function hearing(ear: Camera, at: Point, reach: number) {
  const dx = at.x - ear.position.x;
  const dy = at.y - ear.position.y;
  const dz = at.z - ear.position.z;
  const { x, y, z, w } = ear.quaternion;
  // Dot with the rotated +X axis. Let the sound spread a little when
  // your head passes over it, rather than snap from one ear to the other.
  const right = dx * (1 - 2 * (y * y + z * z)) + 2 * (dy * (x * y + w * z) + dz * (x * z - w * y));
  const d2 = dx * dx + dy * dy + dz * dz;
  return { gain: 1 / (1 + d2 / (reach * reach)), pan: 0.84 * right / Math.sqrt(d2 + 3.5) };
}
