import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { MADE, average, averageOver, flowsIn, mean, share, type Day, type Made } from "@/lib/day";
import { SLICES, bands, duration, ducks, shapeOf, windiestAndCalmest } from "@/lib/why";

const days = JSON.parse(readFileSync("public/days/days.json", "utf8")) as Day[];

describe("wind, sun and the price", () => {
  it("counts every half hour there was any wind, once", () => {
    const all = bands(days, "wind");
    const halves = days.reduce((n, d) => n + d.price.length, 0);
    const counted = all.reduce((n, b) => n + b.halves, 0);
    // The odd band at the end has too few in it to go by
    expect(counted).toBeLessThanOrEqual(halves);
    expect(counted).toBeGreaterThan(halves * 0.97);
    expect(all.reduce((n, b) => n + b.price * b.halves, 0) / counted).toBeCloseTo(
      averageOver(days),
      -1,
    );
  });

  it("only looks at solar while the sun’s up", () => {
    const counted = bands(days, "solar").reduce((n, b) => n + b.halves, 0);
    const halves = days.reduce((n, d) => n + d.price.length, 0);
    expect(counted).toBeLessThan(halves * 0.75);
  });

  it.each(["wind", "solar"] as const)(
    "is cheaper the more %s there is, as the page says",
    (what) => {
      const all = bands(days, what);
      expect(all.length).toBeGreaterThan(3);
      expect(all[all.length - 1].price).toBeLessThan(all[0].price * 0.75);
      for (const b of all) {
        expect(b.low).toBeLessThanOrEqual(b.high);
        expect(b.under).toBeLessThanOrEqual(b.halves);
      }
    },
  );

  it("is dearer on the calmest day than on the windiest", () => {
    const [windiest, calmest] = windiestAndCalmest(days);
    expect(share(windiest, "wind")).toBe(Math.max(...days.map((d) => share(d, "wind"))));
    expect(share(calmest, "wind")).toBe(Math.min(...days.map((d) => share(d, "wind"))));
    expect(average(calmest)).toBeGreaterThan(average(windiest));
  });
});

describe("a duration curve", () => {
  it.each(MADE)("goes from the most %s to the least, and has all of it", (what) => {
    const all = duration(days, what);
    expect(all).toHaveLength(SLICES);
    expect(all.map((s) => s.gw)).toEqual(all.map((s) => s.gw).toSorted((a, b) => b - a));
    const halves = days.flatMap((d) => flowsIn(d).from[what]);
    expect(mean(all.map((s) => s.gw))).toBeCloseTo(mean(halves), 0);
    expect(mean(all.map((s) => s.price))).toBeCloseTo(averageOver(days), 0);
  });

  it("gives every night the same price, whatever time of year it was", () => {
    // The slice it gets dark in has some of the day in it too, so it's the ones after that
    const night = duration(days, "solar")
      .filter((s) => s.gw === 0)
      .slice(1);
    expect(night.length).toBeGreaterThan(SLICES * 0.3);
    for (const s of night) expect(s.price).toBeCloseTo(night[night.length - 1].price, 5);
  });

  it("has power cheap when there’s most wind, and dear when there’s most gas", () => {
    const ends = (what: Made) => {
      const all = duration(days, what).map((s) => s.price);
      return [mean(all.slice(0, 5)), mean(all.slice(-5))];
    };
    const [windy, calm] = ends("wind");
    expect(windy).toBeLessThan(calm);
    const [flatOut, idle] = ends("gas");
    expect(flatOut).toBeGreaterThan(idle);
  });
});

describe("the duck", () => {
  const all = ducks(days);
  const april = all.find((d) => d.month.endsWith("-04"))!;
  const december = all.find((d) => d.month.endsWith("-12"))!;

  it("has a whole day for each month", () => {
    expect(all.length).toBeGreaterThanOrEqual(11);
    for (const d of all) {
      for (const list of [d.used, d.left, d.price]) expect(list).toHaveLength(48);
      for (const [i, gw] of d.left.entries()) expect(gw).toBeLessThanOrEqual(d.used[i] + 0.001);
    }
  });

  it("is the average of the month’s days", () => {
    const some = days.filter((d) => d.date.startsWith(april.month) && d.price.length === 48);
    expect(mean(april.price)).toBeCloseTo(averageOver(some), 5);
  });

  it("has its belly in the day and its head in the evening, and the sun’s what makes it", () => {
    const { belly, head, sun, climb } = shapeOf(april);
    expect(belly).toBeGreaterThanOrEqual(18);
    expect(belly).toBeLessThan(33);
    expect(head).toBeGreaterThan(belly);
    expect(climb).toBeGreaterThan(0);
    expect(sun).toBeGreaterThan(shapeOf(december).sun);
  });
});
