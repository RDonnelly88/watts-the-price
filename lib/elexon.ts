import { withStores, type Fetched, type Forecast } from "./day";
import { isStore, storesIn, type Listed, type Live, type Shift } from "./station";

/*
 * A day from Elexon's public data. No key's needed, and it has to be credited:
 * "Contains BMRS data © Elexon Limited copyright and database right".
 */
const API = "https://data.elexon.co.uk/bmrs/api/v1";

type Row = Record<string, unknown>;

async function rows(path: string, tries = 4): Promise<Row[]> {
  try {
    const res = await fetch(`${API}/${path}${path.includes("?") ? "&" : "?"}format=json`, {
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`${res.status} from ${path}`);
    const body = await res.json();
    return Array.isArray(body) ? body : body.data;
  } catch (error) {
    if (tries <= 1) throw error;
    await new Promise((go) => setTimeout(go, 1500 * (5 - tries)));
    return rows(path, tries - 1);
  }
}

const shift = (date: string, by: number) =>
  new Date(Date.parse(`${date}T00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
const round = (n: number, places: number) => Number(n.toFixed(places));
const HALF = 1_800_000;
const iso = (t: number) => `${new Date(t).toISOString().slice(0, 16)}Z`;
const isAbroad = (fuel: string) => fuel.startsWith("INT");
const wind = (fuel: string) => fuel === "WIND";
const gas = (fuel: string) => fuel === "CCGT" || fuel === "OCGT";
const isOther = (fuel: string) =>
  !wind(fuel) && !gas(fuel) && fuel !== "NUCLEAR" && !isAbroad(fuel);
/** Everything there was but solar, which Elexon's mix leaves out */
const withoutSolar = (here: number[], abroad: number[]) =>
  here.map((gw, i) => gw + Math.max(0, abroad[i]));

/** The odd half hour's never published. Short gaps are drawn straight across, and a day with a long one's no use. */
function filled(all: (number | null)[], what: string, whole: boolean): number[] {
  const known = all.flatMap((n, i) => (n === null ? [] : [i]));
  if (whole && known.length < all.length) throw new Error(`Some of the ${what} isn't in yet`);
  if (known.length < all.length * 0.75) throw new Error(`Too much of the ${what} is missing`);
  return all.map((n, i) => {
    if (n !== null) return n;
    const after = known.find((k) => k > i);
    const before = known.findLast((k) => k < i);
    if (after === undefined || before === undefined) return all[after ?? before!]!;
    return all[before]! + ((all[after]! - all[before]!) * (i - before)) / (after - before);
  });
}

/** Elexon's newest word on each half hour. For some of a year it put solar out twice, first as an early guess. */
function latest(all: Row[]) {
  const out = new Map<string, Row>();
  for (const r of all) {
    const key = [r.settlementDate, r.settlementPeriod, r.psrType].join(" ");
    const other = out.get(key);
    if (!other || String(r.publishTime) > String(other.publishTime)) out.set(key, r);
  }
  return [...out.values()];
}

/** How far either side of a half hour to look for what's usual, and how far under that it has to be to be wrong */
const NEAR = 6;
const UNDER = 0.92;
/**
 * Which half hours have come out short. Each is an average of five-minute readings, and any that never arrived
 * are counted as nothing. Nuclear gives it away: it can't drop and be back within hours, so if it seems to have
 * and everything else has too, it's the readings.
 */
export function shortHalves(nuclear: number[], rest: number[]) {
  const dips = (all: number[], i: number) =>
    all[i] <
    UNDER *
      Math.min(
        Math.max(...all.slice(Math.max(0, i - NEAR), i)),
        Math.max(...all.slice(i + 1, i + 1 + NEAR)),
      );
  return new Set(nuclear.flatMap((_, i) => (dips(nuclear, i) && dips(rest, i) ? [i] : [])));
}
/** The same power, drawn straight across any half hours that came out short. */
const mended = (made: Omit<Fetched["made"], "solar" | "abroad">) => {
  const short = shortHalves(
    made.nuclear,
    made.wind.map((gw, i) => gw + made.gas[i] + made.other[i]),
  );
  const across = (all: number[]) =>
    filled(
      all.map((gw, i) => (short.has(i) ? null : gw)),
      "power",
      false,
    ).map((gw) => round(gw, 2));
  return {
    wind: across(made.wind),
    nuclear: across(made.nuclear),
    gas: across(made.gas),
    other: across(made.other),
  };
};

const LONDON = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", dateStyle: "short" });
/** When a day starts here, which in summer is 11pm the day before in UTC. */
function midnight(date: string) {
  const from = Date.parse(`${shift(date, -1)}T22:00Z`);
  return [0, 1, 2].map((h) => from + h * 3_600_000).find((t) => LONDON.format(t) === date)!;
}
/** How many half hours there are in a day here: 48, but for the two when the clocks change. */
const halvesIn = (date: string) => (midnight(shift(date, 1)) - midnight(date)) / HALF;

/** GW of solar by the half hour, from the share of the mix the Carbon Intensity service puts it at. It's out long before Elexon's. */
async function solarShare(date: string, rest: number[]) {
  const from = midnight(date);
  const res = await fetch(
    `https://api.carbonintensity.org.uk/generation/${iso(from)}/${iso(from + rest.length * HALF)}`,
    { signal: AbortSignal.timeout(30_000) },
  );
  if (!res.ok) throw new Error(`${res.status} for the solar on ${date}`);
  const { data } = (await res.json()) as {
    data: { from: string; generationmix: { fuel: string; perc: number }[] }[];
  };
  const parts = new Map(
    data.map((d) => [
      (Date.parse(d.from) - from) / HALF,
      (d.generationmix.find((g) => g.fuel === "solar")?.perc ?? 0) / 100,
    ]),
  );
  return rest.map((gw, i) => {
    const part = parts.get(i);
    return part === undefined ? null : round((gw * part) / (1 - part), 2);
  });
}

/** The fuel each unit runs on, by its name. */
export async function unitFuels() {
  return new Map(
    (await rows("reference/bmunits/all")).map((u) => [
      String(u.elexonBmUnit),
      typeof u.fuelType === "string" ? u.fuelType : "",
    ]),
  );
}

/** A day. If it has to be whole, then one with any gaps in it is an error, as they may only be late. */
export async function fetchDay(
  date: string,
  fuels: Map<string, string>,
  whole: boolean,
): Promise<Fetched> {
  const paid = "balancing/settlement/indicative/cashflows/all";
  const moved = "balancing/settlement/indicative/volumes/all";
  const [made, sun, market, system, forecast, bidPaid, offerPaid, bidMoved, offerMoved] =
    await Promise.all([
      rows(`datasets/FUELHH?settlementDateFrom=${date}&settlementDateTo=${date}`),
      rows(
        `generation/actual/per-type/wind-and-solar?from=${date}&to=${date}&settlementPeriodFrom=1&settlementPeriodTo=50`,
      ),
      // The day starts at midnight here, which in summer is 11pm the day before in UTC
      rows(
        `balancing/pricing/market-index?from=${shift(date, -1)}T23:00Z&to=${shift(date, 1)}T00:00Z&dataProviders=APXMIDP`,
      ),
      rows(`balancing/settlement/system-prices/${date}`),
      rows(`forecast/generation/wind/history?publishTime=${shift(date, -1)}T17:00Z`),
      rows(`${paid}/bid/${date}`),
      rows(`${paid}/offer/${date}`),
      rows(`${moved}/bid/${date}`),
      rows(`${moved}/offer/${date}`),
    ]);
  const half = halvesIn(date);
  if (system.length !== half) throw new Error("Some of the balancing prices aren't in yet");
  const list = (all: Row[], value: string, is: (r: Row) => boolean = () => true) => {
    const out = new Array<number | null>(half).fill(null);
    for (const r of all) {
      const i = Number(r.settlementPeriod) - 1;
      if (r.settlementDate === date && i < half && is(r) && r.volume !== 0) {
        out[i] = (out[i] ?? 0) + Number(r[value] ?? 0);
      }
    }
    return filled(out, value, whole);
  };
  // Now and again a half hour comes out as nothing at all from anyone, which it can't have been
  const real = new Set(
    made
      .filter((r) => r.fuelType === "NUCLEAR" && Number(r.generation) > 0)
      .map((r) => r.settlementPeriod),
  );
  const gw = (is: (fuel: string) => boolean) =>
    list(
      made.filter((r) => real.has(r.settlementPeriod)),
      "generation",
      (r) => is(String(r.fuelType)),
    ).map((n) => round(n / 1000, 2));
  const sum = (all: Row[], value: string, is: (fuel: string) => boolean = () => true) =>
    all.reduce(
      (n, r) => (is(fuels.get(String(r.bmUnit)) ?? "") ? n + Number(r[value] ?? 0) : n),
      0,
    );
  const all = (r: Row) => r.dataType === "Tagged";
  const abroad = gw(isAbroad);
  const here = mended({
    wind: gw(wind),
    nuclear: gw((f) => f === "NUCLEAR"),
    gas: gw(gas),
    other: gw(isOther),
  });
  let solar: number[];
  try {
    solar = list(latest(sun), "quantity", (r) => r.psrType === "Solar").map((n) =>
      round(n / 1000, 2),
    );
  } catch {
    solar = filled(
      await solarShare(
        date,
        withoutSolar(
          here.wind.map((n, i) => n + here.nuclear[i] + here.gas[i] + here.other[i]),
          abroad,
        ),
      ),
      "solar",
      whole,
    );
  }
  return {
    date,
    made: { ...here, solar, abroad },
    price: list(market, "price").map((n) => round(n, 1)),
    system: list(system, "systemSellPrice").map((n) => round(n, 1)),
    grid: {
      windOff: round(-sum(bidMoved.filter(all), "totalVolumeAccepted", wind) / 1000, 1),
      windPaid: round(sum(bidPaid, "totalCashflow", wind) / 1e6, 2),
      gasOn: round(sum(offerMoved.filter(all), "totalVolumeAccepted", gas) / 1000, 1),
      gasPaid: round(sum(offerPaid, "totalCashflow", gas) / 1e6, 2),
      total: round((sum(bidPaid, "totalCashflow") + sum(offerPaid, "totalCashflow")) / 1e6, 2),
    },
    // Only on the hour, so the half hours between are drawn across and dropped again
    forecast: Array.from({ length: half / 2 }, (_, i) =>
      forecast.find((r) => r.settlementDate === date && Number(r.settlementPeriod) === i * 2 + 1),
    ).map((r) => {
      if (!r) throw new Error("Part of the forecast is missing");
      return round(Number(r.generation) / 1000, 2);
    }),
  };
}

/** Everyone's is a lot to ask for, and too many names won't fit in one address, so it goes a batch at a time. */
async function forUnits(units: string[], path: string) {
  const batches = Array.from({ length: Math.ceil(units.length / 150) }, (_, i) =>
    units.slice(i * 150, i * 150 + 150),
  );
  return (
    await Promise.all(
      batches.map((b) => rows(path + b.map((u) => `&bmUnit=${encodeURIComponent(u)}`).join(""))),
    )
  ).flat();
}

/** What one unit did in a day, by the half hour: MW generated, MWh it was paid to change by, and £ for it. Nothing's there for a part that never happened. */
export type Unit = {
  mw?: number[];
  down?: number[];
  up?: number[];
  downPaid?: number[];
  upPaid?: number[];
  about?: true;
};

/**
 * A unit that's off still uses a bit, which shows as just under nothing. Exactly nothing, this often, while
 * it meant to be running, is a meter that's not been read. Well under nothing is one that's in back to front.
 * That's only so of the first reading. Once it's been corrected, nothing means nothing, and the grid's totals agree.
 */
const UNREAD = { mw: 20, halves: 6 };
const FIRST_READING = "II";
const unreadable = (mw: number | null | undefined, plan: number) =>
  plan >= UNREAD.mw && (!mw || mw < -Math.max(UNREAD.mw, plan / 2));

const MINUTE = 60_000;
/**
 * The most each unit says it could give, in MW, averaged over some minutes from a start. One that breaks down says
 * so there and then, while its plan stands for hours. The newest notice counts, and with none there's no limit.
 */
export function limits(notices: Row[], start: number, minutes: number) {
  const most = new Map<string, number[]>();
  for (const r of notices.toSorted((a, b) =>
    String(a.notificationTime) < String(b.notificationTime) ? -1 : 1,
  )) {
    const unit = String(r.bmUnit);
    const [from, to] = [Date.parse(String(r.timeFrom)), Date.parse(String(r.timeTo))];
    const [low, high] = [Number(r.levelFrom), Number(r.levelTo)];
    const all = most.get(unit) ?? new Array<number>(minutes).fill(Infinity);
    most.set(unit, all);
    const last = Math.min(minutes, (to - start) / MINUTE);
    for (let m = Math.max(0, Math.ceil((from - start) / MINUTE)); m < last; m++) {
      all[m] = low + ((high - low) * (start + m * MINUTE - from)) / (to - from);
    }
  }
  return (unit: string, from: number, to: number) => {
    const some = most.get(unit)?.slice(from, to);
    return some?.length ? sum(some) / some.length : Infinity;
  };
}

/**
 * Every unit's day. Each has to say what it's about to run at, and that plus what it was then told to
 * change by is out by the next morning, and close, so long as it's no more than it said it could give. What the meters read takes about a week, and gets
 * corrected for months. Where one plainly hasn't been read, it's the plan that's used, and it says so.
 */
export async function fetchUnits(date: string, units: string[], metered: boolean) {
  const out: Record<string, Unit> = {};
  const wanted = new Set(units);
  const half = halvesIn(date);
  const add = (
    to: Record<string, Unit>,
    unit: unknown,
    what: Exclude<keyof Unit, "about">,
    period: unknown,
    n: number,
    places: number,
  ) => {
    if (!n || !wanted.has(String(unit))) return;
    const u = (to[String(unit)] ??= {});
    const list = (u[what] ??= new Array<number>(half).fill(0));
    list[Number(period) - 1] = round(list[Number(period) - 1] + n, places);
  };

  const indicative = "balancing/settlement/indicative";
  const around = `from=${shift(date, -1)}T22:30Z&to=${shift(date, 1)}T00:30Z`;
  const [bids, offers, bidPaid, offerPaid, notified, able] = await Promise.all([
    rows(`${indicative}/volumes/all/bid/${date}`),
    rows(`${indicative}/volumes/all/offer/${date}`),
    rows(`${indicative}/cashflows/all/bid/${date}`),
    rows(`${indicative}/cashflows/all/offer/${date}`),
    forUnits(units, `datasets/PN/stream?${around}`),
    forUnits(units, `datasets/MELS/stream?${around}`),
  ]);
  for (const [volumes, flows, moved, paid] of [
    [bids, bidPaid, "down", "downPaid"],
    [offers, offerPaid, "up", "upPaid"],
  ] as const) {
    for (const r of volumes) {
      if (r.dataType === "Tagged") {
        add(out, r.bmUnit, moved, r.settlementPeriod, Number(r.totalVolumeAccepted ?? 0), 1);
      }
    }
    for (const r of flows) {
      add(out, r.bmUnit, paid, r.settlementPeriod, Number(r.totalCashflow ?? 0), 0);
    }
  }

  const plans: Record<string, Unit> = {};
  for (const r of notified) {
    if (r.settlementDate !== date) continue;
    const hours = (Date.parse(String(r.timeTo)) - Date.parse(String(r.timeFrom))) / 3_600_000;
    add(
      plans,
      r.bmUnit,
      "mw",
      r.settlementPeriod,
      (Number(r.levelFrom) + Number(r.levelTo)) * hours,
      3,
    );
  }
  if (!Object.keys(plans).length) throw new Error("No plans in yet");
  const limit = limits(able, midnight(date), half * 30);
  const planned = (unit: string, i: number) =>
    Math.min(
      limit(unit, i * 30, i * 30 + 30),
      (plans[unit]?.mw?.[i] ?? 0) + ((out[unit]?.down?.[i] ?? 0) + (out[unit]?.up?.[i] ?? 0)) * 2,
    );

  const read: Record<string, (number | null)[]> = {};
  const first = new Set<string>();
  if (metered) {
    for (const r of await forUnits(
      units,
      `datasets/B1610/stream?settlementDateFrom=${date}&settlementDateTo=${date}&settlementPeriodFrom=1&settlementPeriodTo=50`,
    )) {
      (read[String(r.bmUnit)] ??= new Array<number | null>(half).fill(null))[
        Number(r.settlementPeriod) - 1
      ] = Number(r.quantity ?? 0) * 2;
      if (r.settlementRunType === FIRST_READING) first.add(String(r.bmUnit));
    }
    if (!Object.keys(read).length) throw new Error("Nothing metered yet");
  }
  for (const unit of new Set([...Object.keys(out), ...Object.keys(plans), ...Object.keys(read)])) {
    const plan = Array.from({ length: half }, (_, i) => planned(unit, i));
    const unread = plan.map(
      (n, i) => (first.has(unit) || !read[unit]) && unreadable(read[unit]?.[i], n),
    );
    const about = !metered || unread.filter(Boolean).length >= UNREAD.halves;
    const mw = plan.map((n, i) =>
      Math.round(!metered || (about && unread[i]) ? n : (read[unit]?.[i] ?? 0)),
    );
    if (out[unit] || mw.some(Boolean)) out[unit] = { ...out[unit], mw, ...(about && { about }) };
  }
  return out;
}

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);

/** Puts units together into the stations they're part of. What a station uses itself isn't something it generated, but what a store uses to fill up is kept, below nothing. */
export function inStations(
  units: Record<string, Unit>,
  stations: readonly Listed[],
  halves: number,
): Record<string, Shift> {
  const out: Record<string, Shift> = {};
  for (const s of stations) {
    const mine = s.units.flatMap((u) => units[u] ?? []);
    const add = (what: Exclude<keyof Unit, "about">) =>
      Array.from({ length: halves }, (_, i) => sum(mine.map((u) => u[what]?.[i] ?? 0)));
    const mw = add("mw").map((n) => Math.round(isStore(s.kind) ? n : Math.max(0, n)));
    const down = add("down").map((n) => Math.round(Math.max(0, -n)));
    const up = add("up").map((n) => Math.round(Math.max(0, n)));
    const paid: [number, number] = [
      Math.round(sum(add("downPaid"))),
      Math.round(sum(add("upPaid"))),
    ];
    if (!mw.some(Boolean) && !sum(down) && !sum(up) && !paid[0] && !paid[1]) continue;
    out[s.id] = {
      ...(mw.some(Boolean) && { mw }),
      ...(sum(down) && { down }),
      ...(sum(up) && { up }),
      ...((paid[0] || paid[1]) && { paid }),
      ...(mine.some((u) => u.about) && { about: true as const }),
    };
  }
  return out;
}

/** What each unit planned to run at in one moment, and what it was to run at once it had been told to change. MW */
function levelsAt(time: number, plans: Row[], orders: Row[]) {
  const level = (r: Row) => {
    const [from, to] = [Date.parse(String(r.timeFrom)), Date.parse(String(r.timeTo))];
    if (from > time || to <= time) return null;
    return (
      Number(r.levelFrom) +
      ((Number(r.levelTo) - Number(r.levelFrom)) * (time - from)) / (to - from)
    );
  };
  const out = new Map<string, { plan: number; mw: number }>();
  for (const r of plans) {
    const mw = level(r);
    if (mw !== null) out.set(String(r.bmUnit), { plan: mw, mw });
  }
  // The newest order is the one that stands
  const newest = new Map<string, number>();
  for (const r of orders) {
    const mw = level(r);
    const unit = String(r.bmUnit);
    const order = Number(r.acceptanceNumber);
    if (mw === null || order <= (newest.get(unit) ?? -1)) continue;
    newest.set(unit, order);
    out.set(unit, { plan: out.get(unit)?.plan ?? 0, mw });
  }
  return out;
}

/** MWh each unit was told to change by in a half hour, from the orders, a minute at a time. Down is below nothing. */
export function toldIn(start: number, plans: Row[], orders: Row[]) {
  const out = new Map<string, { down: number; up: number }>();
  for (let m = 0; m < 30; m++) {
    for (const [unit, { plan, mw }] of levelsAt(start + (m + 0.5) * 60_000, plans, orders)) {
      if (mw === plan) continue;
      const u = out.get(unit) ?? { down: 0, up: 0 };
      u[mw < plan ? "down" : "up"] += (mw - plan) / 60;
      out.set(unit, u);
    }
  }
  return out;
}

/** Elexon adds up what everyone was told about 20 minutes after each half hour, so the last one or two can still be to come. */
const LATE = 2;

/** What's not out yet is taken to be the same as the nearest one that is. */
const nearest = (all: (number | null)[]) => {
  const known = all.flatMap((n, i) => (n === null ? [] : [i]));
  return all.map(
    (n, i) =>
      n ??
      (known.length
        ? all[known.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))]!
        : 0),
  );
};

/** Today up to this minute. The half hour we're in goes by what each station should be doing now, as it's not been added up yet. */
export async function fetchLive(stations: readonly Listed[], now = new Date()): Promise<Live> {
  const date = LONDON.format(now);
  const half = halvesIn(date);
  const start = midnight(date);
  const at = Math.min(half - 1, Math.floor((now.getTime() - start) / HALF));
  const all = stations.flatMap((s) => s.units);
  const [units, market, system, mix, minutes, sun, orders, able, plans] = await Promise.all([
    fetchUnits(date, all, false),
    rows(
      `balancing/pricing/market-index?from=${iso(start)}&to=${iso(now.getTime())}&dataProviders=APXMIDP`,
    ),
    rows(`balancing/settlement/system-prices/${date}`),
    rows(`datasets/FUELHH?settlementDateFrom=${date}&settlementDateTo=${date}`),
    rows(
      `datasets/FUELINST?publishDateTimeFrom=${iso(now.getTime() - HALF)}&publishDateTimeTo=${iso(now.getTime())}`,
    ),
    rows(
      `generation/actual/per-type/wind-and-solar?from=${date}&to=${date}&settlementPeriodFrom=1&settlementPeriodTo=50`,
    ),
    // Orders given in the last few hours can still be standing
    rows(
      `datasets/BOALF/stream?from=${iso(now.getTime() - 4 * 3_600_000)}&to=${iso(now.getTime() + HALF)}`,
    ),
    forUnits(all, `datasets/MELS/stream?from=${iso(start + at * HALF)}&to=${iso(now.getTime())}`),
    Promise.all(
      Array.from({ length: Math.min(LATE, at) + 1 }, (_, i) =>
        rows(
          `balancing/physical/all?dataset=PN&settlementDate=${date}&settlementPeriod=${at + 1 - i}`,
        ),
      ),
    ).then((all) => all.flat()),
  ]);

  for (let i = Math.max(0, at - LATE); i < at; i++) {
    if (Object.values(units).some((u) => u.down?.[i] || u.up?.[i])) continue;
    for (const [u, { down, up }] of toldIn(start + i * HALF, plans, orders)) {
      if (!all.includes(u)) continue;
      const unit = (units[u] ??= {});
      const put = (list: number[] | undefined, n: number) =>
        Array.from({ length: half }, (_, k) => (k === i ? n : (list?.[k] ?? 0)));
      unit.mw = put(unit.mw, Math.round((unit.mw?.[i] ?? 0) + (down + up) * 2));
      unit.down = put(unit.down, round(down, 1));
      unit.up = put(unit.up, round(up, 1));
    }
  }

  const levels = levelsAt(now.getTime(), plans, orders);
  const limit = limits(able, Math.floor(now.getTime() / MINUTE) * MINUTE, 1);
  for (const u of all) {
    const level = levels.get(u) ?? { plan: 0, mw: 0 };
    const [plan, mw] = [level.plan, level.mw].map((n) => Math.min(n, limit(u, 0, 1)));
    const unit = units[u] ?? (plan || mw ? (units[u] = {}) : null);
    if (!unit) continue;
    // The plans run on past now, and those haven't happened
    const upTo = (list: number[] | undefined, last: number) =>
      Array.from({ length: at + 1 }, (_, i) => (i === at ? last : (list?.[i] ?? 0)));
    unit.mw = upTo(unit.mw, Math.round(mw));
    unit.down = upTo(unit.down, Math.min(0, mw - plan) / 2);
    unit.up = upTo(unit.up, Math.max(0, mw - plan) / 2);
  }

  /** What's out so far, by the half hour. */
  const soFar = (from: Row[], value: string, is: (r: Row) => boolean) => {
    const out = new Array<number | null>(at + 1).fill(null);
    for (const r of from) {
      const i = Number(r.settlementPeriod) - 1;
      if (r.settlementDate === date && i <= at && is(r)) out[i] = (out[i] ?? 0) + Number(r[value]);
    }
    return out;
  };
  const newest = minutes.reduce((t, r) => (String(r.startTime) > t ? String(r.startTime) : t), "");
  const gw = (is: (fuel: string) => boolean) => {
    const out = soFar(mix, "generation", (r) => is(String(r.fuelType)));
    out[at] = sum(
      minutes
        .filter((r) => r.startTime === newest && is(String(r.fuelType)))
        .map((r) => Number(r.generation)),
    );
    return nearest(out).map((n) => round(n / 1000, 2));
  };
  const abroad = gw(isAbroad);
  const here = mended({
    wind: gw(wind),
    nuclear: gw((f) => f === "NUCLEAR"),
    gas: gw(gas),
    other: gw(isOther),
  });
  const sunny = soFar(latest(sun), "quantity", (r) => r.psrType === "Solar").map(
    (n) => n && n / 1000,
  );
  // Elexon's solar is a couple of hours behind, so the rest comes from elsewhere. It's no reason to have nothing at all
  const shares = await solarShare(
    date,
    withoutSolar(
      here.wind.map((n, i) => n + here.nuclear[i] + here.gas[i] + here.other[i]),
      abroad,
    ),
  ).catch(() => []);
  const shifts = inStations(units, stations, at + 1);
  return {
    at: now.toISOString(),
    date,
    price: nearest(soFar(market, "price", (r) => Number(r.volume) > 0)).map((n) => round(n, 1)),
    system: nearest(soFar(system, "systemSellPrice", () => true)).map((n) => round(n, 1)),
    ...withStores(
      {
        ...here,
        solar: nearest(sunny.map((n, i) => n ?? shares[i] ?? null)).map((n) => round(n, 2)),
        abroad,
      },
      storesIn(shifts, stations, at + 1),
    ),
    all: shifts,
  };
}

/** GW of wind each hour of a day that's still to come, from the newest forecast there is. */
export async function fetchForecast(date: string, now = new Date()): Promise<Forecast> {
  const all = await rows(
    `datasets/WINDFOR?publishDateTimeFrom=${iso(now.getTime() - 12 * 3_600_000)}&publishDateTimeTo=${iso(now.getTime())}`,
  );
  const published = all.reduce(
    (t, r) => (String(r.publishTime) > t ? String(r.publishTime) : t),
    "",
  );
  const at = new Map(
    all
      .filter((r) => r.publishTime === published)
      .map((r) => [Date.parse(String(r.startTime)), Number(r.generation) / 1000]),
  );
  const hours = Array.from(
    { length: halvesIn(date) / 2 },
    (_, i) => at.get(midnight(date) + i * 2 * HALF) ?? null,
  );
  // Before the small hours' forecast is out, the last hour or two of tomorrow isn't in one
  if (hours.filter((n) => n === null).length > 3) throw new Error(`No forecast for ${date} yet`);
  return { date, published, forecast: nearest(hours).map((n) => round(n, 2)) };
}
