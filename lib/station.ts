import type { Day, Stores } from "./day";

/** What a station runs on. */
export const KIND_NAMES = {
  wind: "Wind",
  solar: "Solar",
  nuclear: "Nuclear",
  gas: "Gas",
  biomass: "Biomass",
  hydro: "Hydro",
  pumped: "Pumped hydro",
  battery: "Battery",
} as const;
export type StationKind = keyof typeof KIND_NAMES;

/** Ones that have to be filled up before there's anything to get out of them. */
export const isStore = (kind: StationKind): kind is "battery" | "pumped" =>
  kind === "battery" || kind === "pumped";

/** £ and GWh. Down is what it was told not to generate, and up is what it was asked to generate on top. */
export type Totals = {
  gwh: number;
  gwa: number | null;
  /** What it took to fill up, and the price it did it at. Nothing, for anything that isn't a store */
  filled: number;
  filledAt: number | null;
  down: number;
  downPaid: number;
  up: number;
  upPaid: number;
};
export type Station = {
  id: number;
  name: string;
  kind: StationKind;
  lon: number;
  lat: number;
  /** Put at the nearest town or village, as nobody's written down quite where it is */
  near: boolean;
  /** The most it generated in any half hour all year, MW */
  most: number;
  /** Where it is on the map, nudged apart from anything it'd be on top of */
  x: number;
  y: number;
} & Totals;

/** Every station, and the last day there's anything from them for */
export type Stations = { to: string; all: Station[] };

/** What a station is, and the units Elexon knows it by. */
export type Listed = { id: number; kind: StationKind; units: string[] };

/** One station's day: MW by the half hour, which goes below nothing for a store that's filling up, MWh it was moved by, and £ for that. What never happened is left out. About means at least some of it's what it planned, for want of a meter reading. */
export type Shift = {
  mw?: number[];
  down?: number[];
  up?: number[];
  paid?: [down: number, up: number];
  about?: true;
};
/** Planned is before any of the meters have been read */
export type StationDay = { date: string; planned?: true; all: Record<string, Shift> };

/** Today so far, from midnight to now, with the half hour we're in at the end. */
export type Live = Pick<Day, "date" | "price" | "system" | "made" | "gave"> & {
  at: string;
  all: Record<string, Shift>;
};

/** All the map needs to know of a day */
export type Priced = Pick<Day, "date" | "price">;

/** The days are kept a week to a file. This is which one a day's in. */
export const fileOf = (date: string) => Math.floor(Date.parse(date) / 604_800_000);

const sum = (all: number[] = []) => all.reduce((a, b) => a + b, 0);

/** MWh generated and what it earned at the market price, and the same for what went on filling up. */
export function soldAndFilled(mw: number[], price: number[]) {
  const side = (of: (n: number) => number) => {
    const all = mw.map((n) => Math.max(0, of(n)) / 2);
    return { mwh: sum(all), worth: sum(all.map((n, i) => n * (price[i] ?? 0))) };
  };
  return { sold: side((n) => n), filled: side((n) => -n) };
}

/** A station's day added up. */
export function dayTotals(shift: Shift | undefined, day: Priced): Totals {
  const { sold, filled } = soldAndFilled(shift?.mw ?? [], day.price);
  return {
    gwh: sold.mwh / 1000,
    gwa: sold.mwh ? sold.worth / sold.mwh : null,
    filled: filled.mwh / 1000,
    filledAt: filled.mwh ? filled.worth / filled.mwh : null,
    down: sum(shift?.down) / 1000,
    downPaid: shift?.paid?.[0] ?? 0,
    up: sum(shift?.up) / 1000,
    upPaid: shift?.paid?.[1] ?? 0,
  };
}

/** GW from all the batteries and all the pumped hydro, by the half hour: what they gave, and that less what they took. */
export function storesIn(
  all: Record<string, Shift>,
  stations: readonly { id: number; kind: StationKind }[],
  halves: number,
) {
  const of = (kind: StationKind, way: (mw: number) => number) => {
    const out = new Array<number>(halves).fill(0);
    for (const s of stations) {
      if (s.kind !== kind) continue;
      for (const [i, mw] of (all[s.id]?.mw ?? []).entries()) out[i] += way(mw) / 1000;
    }
    return out.map((gw) => Number(gw.toFixed(2)));
  };
  const both = (way: (mw: number) => number): Stores => ({
    pumped: of("pumped", way),
    battery: of("battery", way),
  });
  return { net: both((mw) => mw), gave: both((mw) => Math.max(0, mw)) };
}
