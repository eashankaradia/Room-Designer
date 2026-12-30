/**
 * How much the air in the room is moving, 0 (still) to 1: a door swinging or
 * someone walking past stirs it for a moment, and an open window or outside
 * door keeps it moving a little. Candle flames lean with it.
 */
let stirred = 0;
let at = 0;
let breeze = 0;
/** Seconds for it to settle by about two thirds. */
const SETTLES = 1.3;

const seconds = () => performance.now() / 1000;
const left = () => stirred * Math.exp(-Math.max(0, seconds() - at) / SETTLES);

export function stirAir(by: number) {
  stirred = Math.max(left(), Math.min(1, by));
  at = seconds();
}
export const setBreeze = (to: number) => void (breeze = to);
export const airNow = () => Math.min(1, breeze + left());
