import { clamp, noise } from './curve.ts';

/** Soft noise that fits together at its edges. */
function round(x: number, y: number, times: number): number {
  // A walk round two circles comes back to where it started.
  const [a, b] = [x * Math.PI * 2, y * Math.PI * 2];
  const r = times / (Math.PI * 2);
  return (noise(Math.cos(a) * r + 9, Math.sin(a) * r + 9, Math.cos(b) * r + 9) + noise(Math.sin(a) * r + 31, Math.sin(b) * r + 31, Math.cos(b) * r + 31)) / 2;
}
/** Sand as a picture of greys that repeats without a seam: big soft patches, small ones, and single grains. */
export function grit(size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size);
  let seed = 11;
  const grain = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size];
      const soft = round(u, v, 5) * 0.45 + round(u, v, 14) * 0.33 + round(u, v, 40) * 0.22;
      out[y * size + x] = Math.round(255 * clamp((soft - 0.5) * 1.9 + 0.5 + (grain() - 0.5) * 0.24));
    }
  }
  return out;
}
