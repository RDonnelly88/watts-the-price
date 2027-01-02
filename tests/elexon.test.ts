import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchDay, limits, shortHalves } from "@/lib/elexon";

const date = "2026-04-08";
const halves = Array.from({ length: 48 }, (_, i) => i);
/** An April day when everything's steady, but for whatever's said about it. */
const elexon = ({
  mix = (_, mw) => mw,
  sun = () => [{ at: "12:00", mw: 5000 }],
}: {
  mix?: (i: number, mw: number) => number;
  sun?: (i: number) => { at: string; mw: number }[];
}) =>
  vi.stubGlobal("fetch", (url: string) => {
    const each = (row: (i: number) => object[]) =>
      halves.flatMap((i) =>
        row(i).map((r) => ({ settlementDate: date, settlementPeriod: i + 1, ...r })),
      );
    if (url.includes("FUELHH")) {
      const fuels = { WIND: 10_000, NUCLEAR: 4000, CCGT: 8000, BIOMASS: 2000, INTFR: 1000 };
      return Response.json({
        data: each((i) =>
          Object.entries(fuels).map(([fuelType, mw]) => ({
            fuelType,
            generation: fuelType === "INTFR" ? mw : mix(i, mw),
          })),
        ),
      });
    }
    if (url.includes("wind-and-solar")) {
      return Response.json({
        data: each((i) =>
          sun(i).map(({ at, mw }) => ({
            psrType: "Solar",
            quantity: mw,
            publishTime: `${date}T${at}:00Z`,
          })),
        ),
      });
    }
    if (url.includes("market-index")) {
      return Response.json({ data: each(() => [{ price: 80, volume: 100 }]) });
    }
    if (url.includes("system-prices")) {
      return Response.json({ data: each(() => [{ systemSellPrice: 75 }]) });
    }
    if (url.includes("forecast")) {
      return Response.json({ data: each(() => [{ generation: 9000 }]) });
    }
    return Response.json({ data: [] });
  });
afterEach(() => void vi.unstubAllGlobals());

describe("a day from Elexon", () => {
  it("has solar in it once, however many times it was put out", async () => {
    elexon({
      // The newest isn't always the last one in the list
      sun: (i) => [{ at: "14:30", mw: 5000 }, ...(i % 2 ? [{ at: "12:00", mw: 4871.3 }] : [])],
    });
    expect((await fetchDay(date, new Map(), true)).made.solar).toEqual(halves.map(() => 5));
  });

  it("draws straight across a half hour that some of the readings never arrived for", async () => {
    elexon({ mix: (i, mw) => ([22, 23].includes(i) ? mw / 2 : mw) });
    const { made } = await fetchDay(date, new Map(), true);
    expect(made.wind).toEqual(halves.map(() => 10));
    expect(made.nuclear).toEqual(halves.map(() => 4));
    expect(made.gas).toEqual(halves.map(() => 8));
    expect(made.other).toEqual(halves.map(() => 2));
    expect(made.abroad).toEqual(halves.map(() => 1));
  });
});

describe("the most a station could give", () => {
  const start = Date.parse("2027-01-02T09:30Z");
  const notice = (
    told: string,
    from: string,
    to: string,
    levelFrom: number,
    levelTo = levelFrom,
  ) => ({
    bmUnit: "T_KEAD-2",
    notificationTime: `2027-01-02T${told}Z`,
    timeFrom: `2027-01-02T${from}Z`,
    timeTo: `2027-01-02T${to}Z`,
    levelFrom,
    levelTo,
  });

  it("goes by its newest notice, from when that starts", () => {
    const limit = limits(
      // It broke down at 9:45. The list isn't always in order
      [notice("09:45", "09:45", "10:30", 0), notice("05:00", "09:30", "10:30", 820)],
      start,
      60,
    );
    expect(limit("T_KEAD-2", 0, 15)).toBe(820);
    expect(limit("T_KEAD-2", 0, 30)).toBe(410);
    expect(limit("T_KEAD-2", 30, 60)).toBe(0);
  });

  it("is averaged as it climbs, and there’s no limit where nobody’s said", () => {
    const limit = limits([notice("05:00", "09:30", "10:00", 0, 300)], start, 60);
    expect(limit("T_KEAD-2", 0, 30)).toBeCloseTo(145);
    expect(limit("T_KEAD-2", 30, 60)).toBe(Infinity);
    expect(limit("T_OTHER-1", 0, 30)).toBe(Infinity);
  });
});

describe("half hours that have come out short", () => {
  const flat = halves.map(() => 4);
  const dropped = (...at: number[]) => halves.map((i) => (at.includes(i) ? 2 : 4));

  it("are where nuclear and everything else drop together, and come back", () => {
    expect([...shortHalves(dropped(10, 11), dropped(10, 11))]).toEqual([10, 11]);
  });

  it("aren’t a reactor that’s tripped, or the wind dropping", () => {
    expect(shortHalves(dropped(10), flat).size).toBe(0);
    expect(shortHalves(flat, dropped(10)).size).toBe(0);
    const tripped = halves.map((i) => (i < 20 ? 4 : 2));
    expect(shortHalves(tripped, tripped).size).toBe(0);
  });

  it("can’t be told at either end of what there is", () => {
    expect(shortHalves(dropped(0, 47), dropped(0, 47)).size).toBe(0);
  });
});
