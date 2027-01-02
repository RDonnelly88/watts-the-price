import { MADE, gwh, type Day, type Made, type Power } from "./day";

/*
 * Who's in the picture, and what each of them's up to. They don't speak: how they look is worked out from
 * how much power there is from each.
 */

/** From left to right. The last one's out at sea. */
export const CAST = ["wind", "solar", "nuclear", "gas", "battery", "abroad"] as const;

export type Blow = "gale" | "breezy" | "light" | "calm";
/** GW from the big wind farms */
export const blowOf = (gw: number): Blow =>
  gw >= 14 ? "gale" : gw >= 9 ? "breezy" : gw >= 4.5 ? "light" : "calm";

export type Doing = {
  blow: Blow;
  sun: "set" | "low" | "some" | "big";
  /** How light it is, 0 to 1 */
  light: number;
  /** How much of the power's gas, 0 to 1 */
  gas: number;
  battery: "filling" | "emptying" | "resting";
  abroad: "in" | "out" | "still";
};

/** Less than this is as good as nothing, GW */
const STILL = 0.15;
const way = <T>(gw: number, up: T, down: T, still: T) =>
  gw > STILL ? up : gw < -STILL ? down : still;

/** GW from each, in one half hour or on average over the lot. */
const levels = (made: Day["made"], at: number | null) =>
  Object.fromEntries(
    MADE.map((m) => [
      m,
      at === null ? made[m].reduce((a, b) => a + b, 0) / made[m].length : made[m][at],
    ]),
  ) as Record<Made, number>;

export function doing(day: Pick<Day, "made">, at: number | null): Doing {
  const gw = levels(day.made, at);
  const whole = at === null;
  // The sun's only up for part of the day, so a day's average is a good bit under what it got to
  const solar = whole ? gw.solar * 3 : gw.solar;
  return {
    blow: blowOf(gw.wind),
    sun: solar < 0.05 ? "set" : solar < 2 ? "low" : solar < 6 ? "some" : "big",
    light: whole ? 1 : Math.min(1, Math.sqrt(gw.solar / 1.5)),
    gas: gw.gas / MADE.reduce((n, m) => n + Math.max(0, gw[m]), 0),
    // Over a day it's been both
    battery: whole ? "resting" : way(gw.battery, "emptying", "filling", "resting"),
    abroad: way(gw.abroad, "in", "out", "still"),
  };
}

/** What to put under each of them: GW in one half hour, or GWh over the lot. */
export function amount(day: Power, who: Made, at: number | null) {
  if (at !== null) return { n: day.made[who][at], unit: "GW" };
  const net = day.made[who].reduce((a, b) => a + b, 0) / 2;
  return { n: who === "abroad" ? net : gwh(day, who), unit: "GWh" };
}
