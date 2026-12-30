/**
 * How a candle burns: mostly a slow, small waver, and now and then a flutter as
 * the air moves. About -1 to 1. `phase` sets candles apart. The light it gives
 * (flicker) and the flame that is drawn (FLICKER_GLSL) have to stay the same sum.
 */
export function flicker(t: number, phase: number): number {
  const calm = 0.3 * Math.sin(t * 1.7 + phase) + 0.2 * Math.sin(t * 3.1 + phase * 1.7);
  const gust = Math.min(1, Math.max(0, (Math.sin(t * 0.43 + phase * 2.3) - 0.35) / 0.5));
  return calm + gust * (0.32 * Math.sin(t * 11.3 + phase * 3.1) + 0.18 * Math.sin(t * 17.9 + phase));
}

export const FLICKER_GLSL = /* glsl */ `
  float flicker(float t, float phase) {
    float calm = 0.3 * sin(t * 1.7 + phase) + 0.2 * sin(t * 3.1 + phase * 1.7);
    float gust = clamp((sin(t * 0.43 + phase * 2.3) - 0.35) / 0.5, 0.0, 1.0);
    return calm + gust * (0.32 * sin(t * 11.3 + phase * 3.1) + 0.18 * sin(t * 17.9 + phase));
  }
`;
