import type { Season } from "../types";
import { seasonalSun } from "../daylight";

/** The house through a day, an hour at a time: what time it is, how it feels, and how light it is outside. */

export type Vibe = "everyday" | "cosy" | "film" | "friends" | "bedtime";

export const VIBES: Record<Vibe, { label: string; hint: string; /** The hour it is at its best: picking it goes there. */ hour: number }> = {
  everyday: { label: "Everyday", hint: "An ordinary day at home", hour: 7 },
  cosy: { label: "Cosy", hint: "Curtains drawn, warm lamps, feet up", hour: 19 },
  film: { label: "Film night", hint: "Lights right down, everyone round the TV", hour: 20 },
  friends: { label: "Friends over", hint: "Lights on, chatting and dancing", hour: 19 },
  bedtime: { label: "Bedtime", hint: "Bedside lamps, a book, then sleep", hour: 22 },
};
export const VIBE_ORDER: Vibe[] = ["everyday", "cosy", "film", "friends", "bedtime"];

export interface Moment {
  /** 0 to 23. */
  hour: number;
  vibe: Vibe;
  season: Season;
  /** Counts the days played, so no two are quite the same. */
  day: number;
}

export const wrapHour = (h: number) => ((h % 24) + 24) % 24;

/** Light enough outside to do without lamps. Curtains are drawn when it isn't. */
export const isDark = (m: Pick<Moment, "hour" | "season">) => seasonalSun(m.season, m.hour).daylight < 0.2;

/** Everybody is in bed. */
export const isNight = (hour: number) => hour >= 23 || hour < 6;

/** A vibe is about the evening; the rest of the day goes as it always does. */
export function vibeAt(m: Pick<Moment, "hour" | "vibe">): Vibe {
  const from: Record<Vibe, number> = { everyday: 0, cosy: 16, film: 18, friends: 17, bedtime: 20 };
  return m.hour >= from[m.vibe] ? m.vibe : "everyday";
}

export function hourLabel(hour: number) {
  const h = wrapHour(hour);
  return h === 0 ? "Midnight" : h === 12 ? "Midday" : `${h % 12} ${h < 12 ? "am" : "pm"}`;
}

export function partOfDay(hour: number) {
  if (isNight(hour)) return "Night";
  if (hour < 9) return "Early morning";
  if (hour < 12) return "Morning";
  if (hour < 14) return "Lunchtime";
  if (hour < 17) return "Afternoon";
  if (hour < 21) return "Evening";
  return "Late evening";
}

export function seasonOf(date: Date): Season {
  const m = date.getMonth();
  return m === 11 || m < 2 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
}

/** How long an hour lasts on screen, in seconds: the small hours, when everyone is asleep, go by quickly. */
export const hourSeconds = (hour: number) => (hour < 6 ? 6 : 26);
