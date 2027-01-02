import { MADE, flowsIn, mean, share, type Day, type Made } from "./day";

/* Why the price is what it is, going by every half hour of the year. */

/** All the half hours when it generated about this much of the power. */
export type Band = {
  /** From this many percent, up to ten more */
  from: number;
  halves: number;
  /** £/MWh: what it averaged, and what the middle half of them were between */
  price: number;
  low: number;
  high: number;
  /** How many of them it went under nothing in */
  under: number;
};

export const WIDE = 10;
/** With less than a day's worth, it's more about those few hours than about the wind or the sun */
const ENOUGH = 48;

/** Every half hour there was any of it, by how much of the power it was. */
export function bands(days: Day[], what: "wind" | "solar"): Band[] {
  const prices = new Map<number, number[]>();
  for (const d of days) {
    const { from } = flowsIn(d);
    for (const [i, price] of d.price.entries()) {
      const all = MADE.reduce((n, m) => n + from[m][i], 0);
      if (!from[what][i]) continue;
      const band = Math.floor((100 * from[what][i]) / all / WIDE) * WIDE;
      const same = prices.get(band);
      if (same) same.push(price);
      else prices.set(band, [price]);
    }
  }
  return [...prices]
    .filter(([, all]) => all.length >= ENOUGH)
    .toSorted(([a], [b]) => a - b)
    .map(([from, all]) => {
      const sorted = all.toSorted((a, b) => a - b);
      return {
        from,
        halves: all.length,
        price: mean(all),
        low: sorted[Math.floor(all.length / 4)],
        high: sorted[Math.floor((all.length * 3) / 4)],
        under: all.filter((p) => p < 0).length,
      };
    });
}

/** From its best half hour of the year down to its worst, in slices that are each as long as the next. */
export type Duration = {
  /** GW there was in the middle of the slice, so there was at least that much for all the time up to it */
  gw: number;
  /** £/MWh, averaged over the slice */
  price: number;
}[];
export const SLICES = 50;

export function duration(days: Day[], what: Made): Duration {
  const prices = new Map<number, number[]>();
  for (const d of days) {
    const from = flowsIn(d).from[what];
    for (const [i, price] of d.price.entries()) {
      const same = prices.get(from[i]);
      if (same) same.push(price);
      else prices.set(from[i], [price]);
    }
  }
  // Half hours with the same amount in them could go in any order, so they share a price. For the sun that's every night
  const sorted = [...prices]
    .toSorted(([a], [b]) => b - a)
    .flatMap(([gw, same]) => {
      const price = mean(same);
      return same.map(() => ({ gw, price }));
    });
  return Array.from({ length: SLICES }, (_, i) => {
    const from = Math.floor((i * sorted.length) / SLICES);
    const to = Math.floor(((i + 1) * sorted.length) / SLICES);
    return {
      gw: sorted[Math.floor((from + to) / 2)].gw,
      price: mean(sorted.slice(from, to).map((s) => s.price)),
    };
  });
}

/** The day wind did the most of the work, and the day it did the least. */
export const windiestAndCalmest = (days: Day[]) => {
  const sorted = days.toSorted((a, b) => share(b, "wind") - share(a, "wind"));
  return [sorted[0], sorted[sorted.length - 1]] as const;
};

/** An average day in one month, by the half hour. */
export type Duck = {
  /** 2026-04 */
  month: string;
  /** GW that Britain used */
  used: number[];
  /** GW of that the sun didn't cover */
  left: number[];
  price: number[];
};

const HALVES = 48;
/** One for each whole month, oldest first. The days the clocks change are left out, as their half hours don't line up. */
export function ducks(days: Day[]): Duck[] {
  const months = Map.groupBy(
    days.filter((d) => d.price.length === HALVES),
    (d) => d.date.slice(0, 7),
  );
  return [...months]
    .filter(([, all]) => all.length > 20)
    .map(([month, all]) => {
      const each = (of: (d: Day, i: number) => number) =>
        Array.from({ length: HALVES }, (_, i) => mean(all.map((d) => of(d, i))));
      // What goes abroad or into store comes off, as `made` has it
      const used = (d: Day, i: number) => MADE.reduce((n, m) => n + d.made[m][i], 0);
      return {
        month,
        used: each(used),
        left: each((d, i) => used(d, i) - d.made.solar[i]),
        price: each((d, i) => d.price[i]),
      };
    });
}

/** Where the duck's belly and its head are: the lowest it gets in the middle of the day, and the highest after that. */
export function shapeOf({ left, used }: Duck) {
  const find = (from: number, to: number, better: (a: number, b: number) => boolean) => {
    let best = from;
    for (let i = from; i < to; i++) if (better(left[i], left[best])) best = i;
    return best;
  };
  const belly = find(18, 32, (a, b) => a < b);
  const head = find(belly, HALVES, (a, b) => a > b);
  return { belly, head, sun: used[belly] - left[belly], climb: left[head] - left[belly] };
}
