import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { CAST, amount, blowOf, doing } from "@/lib/cast";
import { BRITAIN, MAP } from "@/lib/coast";
import {
  MADE,
  average,
  averageOver,
  earned,
  earnedOver,
  flowsIn,
  flowsOver,
  forecastGwh,
  gwh,
  weekday,
  withStores,
  type Day,
  type Made,
} from "@/lib/day";
import { fetchForecast, fetchUnits, inStations, toldIn } from "@/lib/elexon";
import {
  KIND_NAMES,
  dayTotals,
  fileOf,
  isStore,
  storesIn,
  type StationDay,
  type Stations,
} from "@/lib/station";
import { clues, gridSays, headline, standfirst, why, yearSays } from "@/lib/story";
import {
  KINDS,
  ROUNDS,
  banked,
  pickWeek,
  readGame,
  results,
  settle,
  weeks,
  type Call,
  type Kind,
} from "@/lib/week";

import { normal, random } from "./random";

const days = JSON.parse(readFileSync("public/days/days.json", "utf8")) as Day[];
const starts = weeks(days);

/** What each week scores for someone who always calls it the same way, in order. */
const play = (guess: (today: Day, tomorrow: Day, lately: Day[]) => Call) =>
  starts
    .map((s) =>
      banked(
        results(
          days,
          s,
          Array.from({ length: ROUNDS }, (_, i) =>
            guess(days[s + i], days[s + i + 1], days.slice(s + i - 4, s + i + 1)),
          ),
        ),
      ),
    )
    .toSorted((a, b) => a - b);
const middle = (all: number[]) => all[Math.floor(all.length / 2)];

describe("the days", () => {
  it("are all there, and whole", () => {
    expect(days.length).toBeGreaterThan(350);
    for (const [i, d] of days.entries()) {
      if (i) expect(Date.parse(d.date) - Date.parse(days[i - 1].date)).toBe(86_400_000);
      const halves = d.price.length;
      expect([46, 48, 50]).toContain(halves);
      for (const m of MADE) expect(d.made[m], `${m} on ${d.date}`).toHaveLength(halves);
      expect(d.system).toHaveLength(halves);
      expect(d.forecast).toHaveLength(halves / 2);
      for (const n of [
        ...MADE.flatMap((m) => d.made[m]),
        ...d.price,
        ...d.system,
        ...d.forecast,
        ...Object.values(d.grid),
      ]) {
        expect(Number.isFinite(n), d.date).toBe(true);
      }
      expect(Math.min(...d.made.wind, ...d.made.nuclear), d.date).toBeGreaterThan(0);
      for (const m of ["pumped", "battery"] as const) {
        expect(d.gave[m], `${m} on ${d.date}`).toHaveLength(halves);
        for (const [i, gw] of d.gave[m].entries()) {
          expect(gw, `${m} on ${d.date}`).toBeGreaterThanOrEqual(Math.max(0, d.made[m][i]));
        }
      }
    }
  });

  it("weight what's earned by when it was generated", () => {
    const flat = {
      ...days[0],
      price: [10, 30],
      made: { ...days[0].made, wind: [3, 1], solar: [0, 5] },
    };
    expect(average(flat)).toBe(20);
    expect(earned(flat, "wind")).toBe(15);
    expect(earned(flat, "solar")).toBe(30);
  });

  it("never have a generator running backwards, and only what goes both ways does", () => {
    for (const d of days) {
      for (const m of ["wind", "solar", "nuclear", "gas", "other"] as const) {
        expect(Math.min(...d.made[m]), `${m} on ${d.date}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("split into what came in and what went out, a day at a time or over a run of them", () => {
    const day = {
      made: { ...days[0].made, abroad: [4, -2], battery: [-1, 1] },
      // Some gave half a GW while the others were taking one and a half
      gave: { pumped: [0, 0], battery: [0.5, 1] },
    };
    const { from, to } = flowsIn(day);
    expect([from.abroad, to.abroad]).toEqual([
      [4, 0],
      [0, 2],
    ]);
    expect([from.battery, to.battery]).toEqual([
      [0.5, 1],
      [1.5, 0],
    ]);
    const over = flowsOver([day]);
    expect([over.from.battery, over.to.battery]).toEqual([[0.75], [0.75]]);
    expect(gwh(day, "battery")).toBe(0.75);
  });
});

describe("batteries and pumped hydro", () => {
  it("come out of the rest, which has the pumping taken off it already but not the charging", () => {
    const other = { ...days[0].made, other: [5, 5, 5] };
    const net = { pumped: [1, -2, 0], battery: [0.5, 0, -1] };
    const gave = { pumped: [1, 0, 0], battery: [0.5, 0, 0.25] };
    const { made } = withStores(other, { net, gave });
    expect(made.other).toEqual([3.5, 7, 4.75]);
    expect([made.pumped, made.battery]).toEqual([net.pumped, net.battery]);
  });

  it("are added up from the stations, and nothing else is", () => {
    const shifts = { 1: { mw: [500, -250] }, 2: { mw: [20, -30] }, 3: { mw: [900, 900] }, 4: {} };
    const kinds = ["battery", "battery", "gas", "pumped", "battery"] as const;
    const all = { ...shifts, 5: { mw: [-100, 40] } };
    expect(
      storesIn(
        all,
        kinds.map((kind, i) => ({ id: i + 1, kind })),
        2,
      ),
    ).toEqual({
      net: { pumped: [0, 0], battery: [0.42, -0.24] },
      gave: { pumped: [0, 0], battery: [0.52, 0.04] },
    });
  });

  it("keep what they sold apart from what they bought", () => {
    const t = dayTotals(
      { mw: [-100, -100, 200, 0] },
      { date: "2026-12-21", price: [40, 60, 150, 90] },
    );
    expect([t.gwh, t.gwa, t.filled, t.filledAt]).toEqual([0.1, 150, 0.1, 50]);
    expect(dayTotals(undefined, { date: "2026-12-21", price: [1] })).toMatchObject({
      gwh: 0,
      gwa: null,
      filledAt: null,
    });
  });
});

it("over a year, wind and solar earn under the average and gas over it", () => {
  const part = (m: Made) => earnedOver(days, m) / averageOver(days);
  expect(part("wind")).toBeGreaterThan(0.85);
  expect(part("wind")).toBeLessThan(0.96);
  expect(part("solar")).toBeLessThan(part("wind"));
  expect(part("nuclear")).toBeCloseTo(1, 1);
  expect(part("gas")).toBeGreaterThan(1.1);
  expect(earnedOver([days[9]], "wind")).toBe(earned(days[9], "wind"));
});

describe("a call", () => {
  const day = days[41];
  const right = { wind: gwh(day, "wind"), price: average(day) };

  it("gets everything for being spot on, and never less than nothing", () => {
    expect(settle(day, right).total).toBe(100);
    expect(settle(day, { wind: 9999, price: 9999 }).total).toBe(0);
  });

  it("loses the same for being over as under", () => {
    expect(settle(day, { wind: right.wind + 20, price: right.price - 5 })).toMatchObject({
      windPoints: 40,
      pricePoints: 45,
    });
    expect(settle(day, { wind: right.wind - 20, price: right.price + 5 })).toMatchObject({
      windPoints: 40,
      pricePoints: 45,
    });
  });
});

describe("a week", () => {
  it("can be found of every kind, however the luck falls", () => {
    for (const kind of Object.keys(KINDS) as Kind[]) {
      for (const luck of [0, 0.5, 0.999]) expect(starts).toContain(pickWeek(days, kind, luck));
    }
  });

  it("goes better for knowing the tricks than for copying what's there", () => {
    const next = random(7);
    const guessing = play((t, m) => ({
      wind: forecastGwh(m) + normal(next) * 80,
      price: average(t) + normal(next) * 25,
    }));
    const copying = play((t, m) => ({ wind: forecastGwh(m), price: average(t) }));
    const tricks = play((t, m, lately) => {
      const over = lately.reduce((n, d) => n + forecastGwh(d) - gwh(d, "wind"), 0) / lately.length;
      const wind = forecastGwh(m) - (Math.max(0, over) * forecastGwh(m)) / 300;
      const price = average(t) * (1 - (wind - gwh(t, "wind")) / 1000);
      return { wind, price: price + ({ Monday: 8, Saturday: -5 }[weekday(m.date)] ?? 0) };
    });
    expect(middle(copying)).toBeGreaterThan(middle(guessing) + 30);
    expect(middle(tricks)).toBeGreaterThan(middle(copying) + 30);
  });

  it("is only carried on if it makes sense", () => {
    const good = { from: "2026-03-01", calls: [{ wind: 200, price: 90 }] };
    expect(readGame(good)).toEqual(good);
    // One from when there were bets
    expect(readGame({ from: "2026-03-01", calls: [{ wind: 200, price: 90, mw: 10 }] })).toEqual(
      good,
    );
    for (const bad of [
      null,
      3,
      {},
      { from: 3, calls: [] },
      { from: "x", calls: [{ wind: "lots", price: 1 }] },
      { from: "x", calls: [{ wind: 1 }] },
    ]) {
      expect(readGame(bad)).toBeNull();
    }
  });
});

const SENSIBLE = /NaN|undefined|Infinity|['"—]|about \*\*−/;
it("there's something sensible to say about every day", () => {
  for (let i = 7; i < days.length; i++) {
    const [y, d] = [days[i - 1], days[i]];
    for (const s of [
      ...gridSays(d),
      headline(d, averageOver(days)),
      standfirst(d),
      why(y, d),
      ...clues(days.slice(i - 7, i), d),
    ]) {
      expect(s, d.date).not.toMatch(SENSIBLE);
      expect(s.length).toBeGreaterThan(5);
    }
  }
  for (const s of yearSays(days)) expect(s).not.toMatch(SENSIBLE);
});

it("a day's called cheap or dear by what's usual, not by a fixed price", () => {
  const usual = average(days[0]);
  expect(headline(days[0], usual)).toContain("about the usual price");
  expect(headline(days[0], usual * 2)).toContain("cheaper than usual");
  expect(headline(days[0], usual / 2)).toContain("dearer than usual");
});

describe("the map", () => {
  const { to, all: stations } = JSON.parse(
    readFileSync("public/days/stations.json", "utf8"),
  ) as Stations;
  const seen = days.filter((d) => d.date <= to);
  const weeksOf = new Map(
    [...new Set(seen.map((d) => fileOf(d.date)))].map((k) => [
      k,
      JSON.parse(readFileSync(`public/days/map/${k}.json`, "utf8")) as StationDay[],
    ]),
  );
  const on = (date: string) => weeksOf.get(fileOf(date))?.find((d) => d.date === date);

  it("has every station on it, once", () => {
    expect(BRITAIN.startsWith("M")).toBe(true);
    expect(stations.length).toBeGreaterThan(250);
    expect(new Set(stations.map((s) => s.name + s.kind)).size).toBe(stations.length);
    for (const s of stations) {
      expect(Object.keys(KIND_NAMES)).toContain(s.kind);
      expect(s.x > 0 && s.x < MAP.width && s.y > 0 && s.y < MAP.height, s.name).toBe(true);
    }
  });

  // Now and again Elexon never puts one out, like 8 December 2026
  it("has nearly every day up to the last one", () => {
    expect(seen.length).toBeGreaterThan(330);
    expect(seen.filter((d) => !on(d.date)).length).toBeLessThan(5);
  });

  it("adds up to what the year says", () => {
    const sums = new Map(stations.map((s) => [s.id, { mwh: 0, earned: 0, down: 0, paid: 0 }]));
    for (const d of seen) {
      for (const s of stations) {
        const shift = on(d.date)?.all[s.id];
        const t = dayTotals(shift, d);
        const sum = sums.get(s.id)!;
        sum.mwh += t.gwh * 1000;
        sum.earned += t.gwh * 1000 * (t.gwa ?? 0);
        sum.down += t.down * 1000;
        sum.paid += t.downPaid;
        for (const list of [shift?.mw, shift?.down, shift?.up]) {
          if (list) expect(list.length, `${s.name} on ${d.date}`).toBe(d.price.length);
        }
      }
    }
    for (const s of stations) {
      const sum = sums.get(s.id)!;
      expect(Math.abs(sum.mwh / 1000 - s.gwh), s.name).toBeLessThan(0.1);
      expect(Math.abs(sum.down / 1000 - s.down), s.name).toBeLessThan(0.1);
      expect(sum.paid, s.name).toBe(s.downPaid);
      if (s.gwh > 1) expect(Math.abs(sum.earned / sum.mwh - s.gwa!), s.name).toBeLessThan(0.1);
    }
  });

  it("has nothing running backwards that isn’t a battery or pumped hydro", () => {
    for (const s of stations.filter((one) => !isStore(one.kind))) {
      for (const d of seen) {
        const least = Math.min(0, ...(on(d.date)?.all[s.id]?.mw ?? []));
        expect(least, `${s.name} on ${d.date}`).toBe(0);
      }
      expect(s.filled ?? 0, s.name).toBe(0);
    }
  });

  it("agrees with the country’s wind, less what isn’t metered on its own", () => {
    const wind = new Set(stations.filter((s) => s.kind === "wind").map((s) => String(s.id)));
    for (const d of seen.filter((s) => on(s.date))) {
      const mine = Object.entries(on(d.date)!.all).reduce(
        (n, [id, s]) => n + (wind.has(id) ? dayTotals(s, d).gwh : 0),
        0,
      );
      expect(mine / gwh(d, "wind"), d.date).toBeGreaterThan(0.6);
      expect(mine / gwh(d, "wind"), d.date).toBeLessThan(1.15);
    }
  });
});

describe("the picture", () => {
  /** One half hour with this much from each, GW */
  const half = (gw: Partial<Record<Made, number>>) => ({
    made: Object.fromEntries(MADE.map((m) => [m, [gw[m] ?? 0]])) as Day["made"],
  });

  it("shows which way the power's going", () => {
    expect(doing(half({ gas: 5, battery: 1, abroad: 3 }), 0)).toMatchObject({
      battery: "emptying",
      abroad: "in",
    });
    expect(doing(half({ gas: 5, battery: -1, abroad: -3 }), 0)).toMatchObject({
      battery: "filling",
      abroad: "out",
    });
    expect(doing(half({ gas: 5, battery: 0.02, abroad: -0.05 }), 0)).toMatchObject({
      battery: "resting",
      abroad: "still",
    });
  });

  it("gets dark when there's no sun, and never at all over a whole day", () => {
    expect(doing(half({ wind: 9 }), 0)).toMatchObject({ sun: "set", light: 0 });
    expect(doing(half({ wind: 9, solar: 12 }), 0)).toMatchObject({ sun: "big", light: 1 });
    expect(doing(half({ wind: 9 }), null).light).toBe(1);
  });

  it("blows harder the more wind there is", () => {
    expect([1, 6, 10, 20].map(blowOf)).toEqual(["calm", "light", "breezy", "gale"]);
  });

  it("has a real amount under everybody, every day", () => {
    for (const d of days) {
      for (const who of CAST) {
        for (const at of [null, 0, d.price.length - 1]) {
          expect(Number.isFinite(amount(d, who, at).n), `${who} on ${d.date}`).toBe(true);
        }
      }
      expect(doing(d, 0).gas).toBeGreaterThanOrEqual(0);
      expect(doing(d, 0).gas).toBeLessThanOrEqual(1);
    }
  });
});

describe("what a station generated", () => {
  const halves = Array.from({ length: 48 }, (_, i) => i);
  const date = "2026-12-21";
  const at = (i: number) => new Date(Date.parse(`${date}T00:00Z`) + i * 1_800_000).toISOString();
  /** Everyone plans 400 MW all day, and the grid takes 100 MW off the first one in the first half hour */
  const elexon = (
    meters: Record<string, (i: number) => number>,
    run = "II",
    able: Record<string, (i: number) => number> = {},
  ) =>
    vi.stubGlobal("fetch", (url: string) => {
      const units = [...url.matchAll(/bmUnit=([^&]+)/g)].map((m) => m[1]);
      const each = (row: (unit: string, i: number) => object) =>
        units.flatMap((bmUnit) =>
          halves.map((i) => ({
            settlementDate: date,
            settlementPeriod: i + 1,
            bmUnit,
            ...row(bmUnit, i),
          })),
        );
      if (url.includes("/PN/")) {
        return Response.json(
          each((_, i) => ({ timeFrom: at(i), timeTo: at(i + 1), levelFrom: 400, levelTo: 400 })),
        );
      }
      if (url.includes("/MELS/")) {
        return Response.json(
          each((unit, i) => {
            const most = able[unit]?.(i) ?? 400;
            return {
              timeFrom: at(i),
              timeTo: at(i + 1),
              levelFrom: most,
              levelTo: most,
              notificationTime: at(0),
            };
          }),
        );
      }
      if (url.includes("/B1610/")) {
        return Response.json(
          Object.keys(meters).length
            ? each((unit, i) => ({ quantity: meters[unit](i) / 2, settlementRunType: run }))
            : [],
        );
      }
      if (url.includes("volumes/all/bid")) {
        return Response.json({
          data: [
            { dataType: "Tagged", bmUnit: "T_A-1", settlementPeriod: 1, totalVolumeAccepted: -50 },
          ],
        });
      }
      return Response.json({ data: [] });
    });
  const total = (all: number[] = []) => all.reduce((a, b) => a + b, 0) / 2;
  afterEach(() => void vi.unstubAllGlobals());

  it("is the plan and what it was told to change, until the meters are in", async () => {
    elexon({});
    const { "T_A-1": a } = await fetchUnits(date, ["T_A-1"], false);
    expect(a.about).toBe(true);
    expect(a.mw?.slice(0, 2)).toEqual([300, 400]);
    await expect(fetchUnits(date, ["T_A-1"], true)).rejects.toThrow("Nothing metered yet");
  });

  it("is no more than it says it could give, whatever it planned", async () => {
    elexon({}, "II", { "T_BROKE-1": (i) => (i < 20 ? 400 : 0) });
    const { "T_BROKE-1": broke } = await fetchUnits(date, ["T_BROKE-1"], false);
    expect(broke.mw).toEqual(halves.map((i) => (i < 20 ? 400 : 0)));
  });

  it("believes a meter that reads nothing for one that had broken down", async () => {
    elexon({ "T_BROKE-1": () => 0 }, "II", { "T_BROKE-1": () => 0 });
    const { "T_BROKE-1": broke } = await fetchUnits(date, ["T_BROKE-1"], true);
    expect([total(broke?.mw), broke?.about]).toEqual([0, undefined]);
  });

  it("is what the meters say, unless they weren’t read or are back to front", async () => {
    elexon({
      "T_OK-1": () => 380,
      "T_UNREAD-1": () => 0,
      "T_BACKWARDS-1": () => -395,
      "T_BROKE-1": (i) => (i < 10 ? 390 : -3),
    });
    const units = await fetchUnits(
      date,
      ["T_OK-1", "T_UNREAD-1", "T_BACKWARDS-1", "T_BROKE-1"],
      true,
    );
    expect([total(units["T_OK-1"].mw), units["T_OK-1"].about]).toEqual([9120, undefined]);
    expect([total(units["T_UNREAD-1"].mw), units["T_UNREAD-1"].about]).toEqual([9600, true]);
    expect([total(units["T_BACKWARDS-1"].mw), units["T_BACKWARDS-1"].about]).toEqual([9600, true]);
    // One that broke down really did stop
    expect([total(units["T_BROKE-1"].mw), units["T_BROKE-1"].about]).toEqual([
      1950 - 57,
      undefined,
    ]);
  });

  it("takes the meters’ word for it once they’ve been corrected", async () => {
    elexon({ "T_OFF-1": () => 0 }, "SF");
    expect((await fetchUnits(date, ["T_OFF-1"], true))["T_OFF-1"]).toBeUndefined();
  });

  it("adds a station’s units together, and doesn’t count what it uses itself", () => {
    const all = inStations(
      {
        "T_A-1": { mw: [100, -5], down: [-10, 0], downPaid: [500, 0] },
        "T_A-2": { mw: [50, -5], about: true },
      },
      [
        { id: 7, kind: "gas", units: ["T_A-1", "T_A-2"] },
        { id: 8, kind: "gas", units: ["T_B-1"] },
      ],
      2,
    );
    expect(all).toEqual({ 7: { mw: [150, 0], down: [10, 0], paid: [500, 0], about: true } });
  });

  it("does count what a battery uses to fill up", () => {
    const units = { "E_A-1": { mw: [-50, 40] }, "E_A-2": { mw: [-10, 0] } };
    const listed = [{ id: 7, kind: "battery" as const, units: ["E_A-1", "E_A-2"] }];
    expect(inStations(units, listed, 2)).toEqual({ 7: { mw: [-60, 40] } });
  });
});

describe("tomorrow's forecast", () => {
  const now = new Date("2026-12-31T10:00Z");
  /** What's published at each time: GW for so many hours from midnight */
  const forecasts = (all: { published: string; gw: number; hours: number }[]) =>
    vi.stubGlobal("fetch", () =>
      Response.json({
        data: all.flatMap(({ published, gw, hours }) =>
          Array.from({ length: hours }, (_, i) => ({
            publishTime: published,
            startTime: new Date(Date.parse("2027-01-01T00:00Z") + i * 3_600_000).toISOString(),
            generation: gw * 1000,
          })),
        ),
      }),
    );
  afterEach(() => void vi.unstubAllGlobals());

  it("is the newest one there is", async () => {
    forecasts([
      { published: "2026-12-31T05:30:00Z", gw: 9, hours: 24 },
      { published: "2026-12-31T08:30:00Z", gw: 12, hours: 24 },
    ]);
    const next = await fetchForecast("2027-01-01", now);
    expect(next.published).toBe("2026-12-31T08:30:00Z");
    expect(forecastGwh(next)).toBe(12 * 24);
  });

  it("can be missing its last couple of hours, but not half the day", async () => {
    forecasts([{ published: "2026-12-31T08:30:00Z", gw: 12, hours: 22 }]);
    expect((await fetchForecast("2027-01-01", now)).forecast).toHaveLength(24);
    forecasts([{ published: "2026-12-31T08:30:00Z", gw: 12, hours: 12 }]);
    await expect(fetchForecast("2027-01-01", now)).rejects.toThrow("No forecast");
  });
});

describe("a half hour that Elexon hasn't added up yet", () => {
  const start = Date.parse("2026-12-31T10:00Z");
  const row = (
    bmUnit: string,
    from: number,
    to: number,
    levelFrom: number,
    levelTo: number,
    acceptanceNumber?: number,
  ) => ({
    bmUnit,
    timeFrom: new Date(start + from * 60_000).toISOString(),
    timeTo: new Date(start + to * 60_000).toISOString(),
    levelFrom,
    levelTo,
    acceptanceNumber,
  });

  it("goes by the orders, and the newest one where there are two", () => {
    const plans = [
      row("WIND", 0, 30, 100, 100),
      row("GAS", 0, 30, 0, 0),
      row("LEFT", 0, 30, 50, 50),
    ];
    const orders = [
      row("WIND", 0, 30, 0, 0, 2),
      row("WIND", 0, 30, 80, 80, 1),
      row("GAS", 15, 45, 200, 200, 1),
    ];
    const told = toldIn(start, plans, orders);
    expect(told.get("WIND")!.down).toBeCloseTo(-50);
    expect(told.get("WIND")!.up).toBe(0);
    expect(told.get("GAS")!.up).toBeCloseTo(50);
    expect(told.has("LEFT")).toBe(false);
  });
});
