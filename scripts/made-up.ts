/**
 * A year that never happened, in the shape the database gives: for checking a pull request that isn't
 * allowed the database login, which is every one of Dependabot's. It comes out the same every time.
 *
 * The game's tests run on it, so it behaves the way a real year does. Wind comes and goes over a few days,
 * the forecast runs high, gas fills in whatever's left, and the price follows the gas.
 */
import type { Fetched } from "@/lib/day";
import { soldAndFilled, type StationKind } from "@/lib/station";
import { normal, random } from "@/tests/random";

const FIRST = Date.parse("2025-12-31");
const LENGTH = 366;
/** The days the clocks change, which are an hour short and an hour long */
const HALVES: Record<string, number> = { "2026-03-29": 46, "2026-10-25": 50 };
/** How many days at the end haven't had their meters read */
const UNREAD = 7;

const STATIONS = {
  wind: 130,
  gas: 60,
  battery: 40,
  hydro: 12,
  solar: 8,
  biomass: 6,
  nuclear: 4,
  pumped: 3,
} satisfies Record<StationKind, number>;

const next = random(1);
const between = (low: number, high: number) => low + next() * (high - low);
const round = (n: number, dp: number) => Number(n.toFixed(dp));
const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
/** A bump in the day, that's 1 at its hour and gone a few hours either side */
const bump = (hour: number, at: number, wide: number) => Math.exp(-(((hour - at) / wide) ** 2));

function days(): Fetched[] {
  // Each midnight's wind in GW, and the day's runs from one to the next
  const midnights = [9];
  while (midnights.length <= LENGTH) {
    const last = midnights.at(-1)!;
    midnights.push(Math.min(17, Math.max(0.8, 9 + (last - 9) * 0.45 + normal(next) * 4.4)));
  }
  return Array.from({ length: LENGTH }, (_, n) => {
    const time = new Date(FIRST + n * 86_400_000);
    const date = time.toISOString().slice(0, 10);
    const hours = Array.from({ length: HALVES[date] ?? 48 }, (_, i) => i / 2);
    // 1 at midsummer, and −1 at midwinter
    const summer = -Math.cos((2 * Math.PI * (n + 10)) / 365);
    const busy = { 0: -3.5, 1: 1, 6: -2.5 }[time.getUTCDay()] ?? 0;
    const sunny = between(0.3, 1) * (9 + 7 * summer);

    const wind = hours.map((h) => {
      const along = h / (hours.length / 2);
      return midnights[n] * (1 - along) + midnights[n + 1] * along + 0.3 * Math.sin(h);
    });
    const solar = hours.map((h) => (h > 5 && h < 20 ? sunny * bump(h, 12.5, 3) : 0));
    const nuclear = hours.map(() => between(3.9, 4.1));
    const other = hours.map((h) => 2 + 2 * bump(h, 18, 3));
    const abroad = hours.map((h) => 2.5 - 3 * bump(h, 3, 3));
    const left = hours.map((h, i) => {
      const wanted = 27 - 3 * summer + busy + 5 * bump(h, 8.5, 3) + 11 * bump(h, 18, 3);
      return wanted - wind[i] - solar[i] - nuclear[i] - other[i] - abroad[i];
    });
    const gas = left.map((gw) => Math.max(0.5, gw));

    // It goes under nothing when there's more about than anybody wants
    const dear = normal(next) * 3;
    const price = left.map((gw) => 62 + dear + 3.8 * gw + between(-3, 3));
    const windOff = round(Math.max(0, (sum(wind) / 2 - 120) * between(0.1, 0.25)), 1);
    const gasOn = round(between(10, 80), 1);
    const [windPaid, gasPaid] = [round(windOff * 0.02, 2), round(gasOn * 0.17, 2)];
    const high = 1.17 + normal(next) * 0.06;
    const two = (all: number[]) => all.map((gw) => round(gw, 2));
    return {
      date,
      made: {
        wind: two(wind),
        solar: two(solar),
        nuclear: two(nuclear),
        other: two(other),
        gas: two(gas),
        abroad: two(abroad),
      },
      price: price.map((p) => round(p, 1)),
      system: price.map((p) => round(p + between(-25, 25), 1)),
      grid: { windOff, windPaid, gasOn, gasPaid, total: round(windPaid + gasPaid + 1, 2) },
      forecast: two(wind.filter((_, i) => i % 2 === 0).map((gw) => gw * high)),
    };
  });
}

function stations() {
  return Object.entries(STATIONS)
    .flatMap(([kind, many]) =>
      Array.from({ length: many }, (_, i) => ({
        name: `Made-up ${kind} ${i + 1}`,
        kind: kind as StationKind,
      })),
    )
    .map((s, id) => ({
      ...s,
      id,
      lon: round(between(-4.5, -0.5), 3),
      lat: round(between(51, 57.5), 3),
      near: id % 9 === 0,
      units: [`T_MADE-${id}`],
    }));
}

/**
 * What a station generated on a day, MW. Most kinds split what the country did between them. Stores fill up
 * overnight and empty again for the evening.
 */
function generated(kind: StationKind, day: Fetched, size: number) {
  const many = STATIONS[kind];
  const part = (all: number[], of: number) =>
    all.map((gw) => Math.round((Math.max(0, gw) * 1000 * of * size) / many));
  if (kind === "wind") return part(day.made.wind, 0.85);
  if (kind === "gas" || kind === "nuclear") return part(day.made[kind], 0.95);
  if (kind === "solar") return part(day.made.solar, 0.1);
  if (kind === "biomass" || kind === "hydro") return part(day.made.other, 0.4);
  return day.price.map((_, i) => {
    if (i < 8) return Math.round(-45 * size);
    return i > 33 && i < 40 ? Math.round(50 * size) : 0;
  });
}

/** One station's day as the database has it: MW by the half hour, and what it was told to change in MWh. */
function row(
  date: string,
  day: Fetched,
  station: ReturnType<typeof stations>[number],
  old: number,
) {
  const { id, kind } = station;
  // Between a half and one and a half times as big as the rest of its kind, evenly so they add up
  const size = 0.5 + ((id * 7) % 11) / 10;
  const mw = generated(kind, day, size);
  const moved = (chance: number) =>
    next() < chance ? day.price.map((_, i) => (i < 6 ? Math.round(10 * size) : 0)) : null;
  const down = moved(kind === "wind" ? 0.2 : 0.05);
  const up = moved(kind === "gas" || kind === "battery" ? 0.2 : 0);
  const { sold } = soldAndFilled(mw, day.price);
  return {
    date,
    station: id,
    mw: mw.some(Boolean) ? mw : null,
    down,
    up,
    down_paid: Math.round(sum(down ?? []) * (kind === "wind" ? 20 : -60)),
    up_paid: Math.round(sum(up ?? []) * 150),
    mwh: sold.mwh,
    earned: sold.worth,
    most: Math.max(...mw),
    about: old < UNREAD,
  };
}

export function madeUp() {
  const year = days();
  const listed = stations();
  const rows = year.flatMap((day, i) =>
    listed.map((s) => row(day.date, day, s, year.length - 1 - i)),
  );
  return { days: year, rows, listed };
}
