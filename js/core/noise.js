// Ruído de valor 3D usado para esculpir a teia cósmica.
import { hash } from './rng.js';

const fade = (t) => t * t * (3 - 2 * t);
const at = (s, x, y, z) => hash(s, x, y, z) / 4294967296;

export function noise3(seed, x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const u = fade(x - ix), v = fade(y - iy), w = fade(z - iz);
  const mix = (a, b, t) => a + (b - a) * t;
  const plane = (k) => mix(
    mix(at(seed, ix, iy, k), at(seed, ix + 1, iy, k), u),
    mix(at(seed, ix, iy + 1, k), at(seed, ix + 1, iy + 1, k), u), v);
  return mix(plane(iz), plane(iz + 1), w);
}
