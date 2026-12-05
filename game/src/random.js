// A small seeded random number generator (mulberry32): the same seed gives the same
// sector, the same planets and the same screenshots, which is what makes the game
// deterministic and its screenshot scenes repeatable.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max) from the seeded generator. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max] from the seeded generator. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One element of `items`, picked by the seeded generator. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** Clamp `value` into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Shortest signed angle from `from` to `to`, in (-PI, PI]. */
export function angleDifference(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Format a mission-clock second count as MM:SS. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Roman numerals for planet names (灯塔-I, 天琴-II, ...). */
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
export function romanNumeral(index) {
  return ROMAN[index] ?? String(index + 1);
}
