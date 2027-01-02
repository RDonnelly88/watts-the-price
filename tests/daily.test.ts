import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  daysAfter,
  howLong,
  londonNow,
  readCalls,
  settled,
  shareDay,
  streak,
  waiting,
} from "@/lib/daily";
import { average, forecastGwh, gwh, type Day } from "@/lib/day";

const days = JSON.parse(readFileSync("public/days/days.json", "utf8")) as Day[];
const last = days[days.length - 1];
const call = { wind: 250, price: 90 };

describe("when a call closes", () => {
  it("is midnight in London, in winter and in summer", () => {
    expect(londonNow(new Date("2027-01-02T23:59:30Z"))).toEqual({ date: "2027-01-02", left: 1 });
    expect(londonNow(new Date("2027-01-03T00:00:00Z"))).toEqual({
      date: "2027-01-03",
      left: 24 * 60,
    });
    // An hour ahead
    expect(londonNow(new Date("2026-07-01T22:30:00Z"))).toEqual({ date: "2026-07-01", left: 30 });
    expect(londonNow(new Date("2026-07-01T23:10:00Z")).date).toBe("2026-07-02");
  });

  it("is said in hours until there's less than one", () => {
    expect([200, 119, 60, 59, 1].map(howLong)).toEqual([
      "3 hours",
      "1 hour",
      "1 hour",
      "59 minutes",
      "1 minute",
    ]);
  });

  it("counts days over the ends of months and when the clocks change", () => {
    expect(daysAfter("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysAfter("2026-03-28", 2)).toBe("2026-03-30");
    expect(daysAfter("2026-10-26", -2)).toBe("2026-10-24");
  });
});

describe("a call on tomorrow", () => {
  it("is scored once its day's in, next to going with the forecast", () => {
    const date = last.date;
    const before = days[days.length - 2];
    const [done, ...rest] = settled(days, {
      [date]: { wind: gwh(last, "wind"), price: average(last) },
    });
    expect(rest).toEqual([]);
    expect(done).toMatchObject({ date, before, mine: { total: 100 } });
    expect(Math.abs(done.easy.windOff)).toBeCloseTo(
      Math.abs(forecastGwh(last) - gwh(last, "wind")),
    );
    expect(Math.abs(done.easy.priceOff)).toBeCloseTo(Math.abs(average(before) - average(last)));
  });

  it("isn't scored before then, and is waited for once its day's begun", () => {
    const today = daysAfter(last.date, 2);
    const calls = Object.fromEntries([0, 1, 2, 3].map((n) => [daysAfter(last.date, n), call]));
    expect(settled(days, calls).map((d) => d.date)).toEqual([last.date]);
    expect(waiting(days, calls, today)).toEqual([daysAfter(last.date, 1), today]);
  });

  it("comes newest first, and one from before any day that's kept is left out", () => {
    const calls = {
      [days[0].date]: call,
      [days[5].date]: call,
      [days[9].date]: call,
      "2020-01-01": call,
    };
    expect(settled(days, calls).map((d) => d.date)).toEqual([days[9].date, days[5].date]);
  });

  it("can be sent to somebody, with what was said and what happened", () => {
    const [done] = settled(days, { [last.date]: call });
    const text = shareDay(done, "https://a.test");
    expect(text).toContain(`${done.mine.total} out of 100`);
    expect(text).toContain("said 250 GWh");
    expect(text.split("\n").at(-1)).toBe("https://a.test");
  });
});

it("a run of days lasts until one's missed, and today's still counts before tomorrow's is in", () => {
  const on = (...dates: string[]) => Object.fromEntries(dates.map((d) => [d, call]));
  expect(streak({}, "2027-01-02")).toBe(0);
  expect(streak(on("2027-01-01", "2027-01-02"), "2027-01-02")).toBe(2);
  expect(streak(on("2027-01-01", "2027-01-02", "2027-01-03"), "2027-01-02")).toBe(3);
  expect(streak(on("2026-12-31", "2027-01-02", "2027-01-03"), "2027-01-02")).toBe(2);
  expect(streak(on("2026-12-31", "2027-01-01"), "2027-01-02")).toBe(0);
});

it("saved calls that make no sense are dropped, and the rest are kept", () => {
  expect(
    readCalls({
      "2027-01-02": call,
      "2027-01-03": { wind: "lots", price: 1 },
      "2027-01-04": null,
      tomorrow: call,
    }),
  ).toEqual({ "2027-01-02": call });
  for (const bad of [null, 3, "x", [call]]) expect(readCalls(bad)).toBeNull();
});
