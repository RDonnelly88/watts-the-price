/** Where the power came from, in the order they're stacked. */
export const MADE = [
  "nuclear",
  "wind",
  "solar",
  "other",
  "gas",
  "abroad",
  "pumped",
  "battery",
] as const;
export type Made = (typeof MADE)[number];

export const MADE_NAMES: Record<Made, string> = {
  nuclear: "Nuclear",
  wind: "Wind",
  solar: "Solar",
  other: "The rest",
  gas: "Gas",
  abroad: "From abroad",
  pumped: "Pumped hydro",
  battery: "Batteries",
};

/** What can go below nothing: power going abroad, or filling something up. */
export const BOTH_WAYS = {
  abroad: "Sent abroad",
  pumped: "Pumping",
  battery: "Filling up",
} as const;
const goesBothWays = (m: Made): m is keyof typeof BOTH_WAYS => m in BOTH_WAYS;
/** What to call it, by which way it's going. */
export const nameOf = (m: Made, gw: number) =>
  gw < -0.05 && goesBothWays(m) ? BOTH_WAYS[m] : MADE_NAMES[m];

/** What power's kept in. Some of each are filling up while others are emptying, all over the country. */
const STORES = ["pumped", "battery"] as const;
export type Stores = Record<(typeof STORES)[number], number[]>;
const isStored = (m: Made): m is keyof Stores => (STORES as readonly Made[]).includes(m);

/** One real day. Everything in a list is by the half hour, from midnight. */
export type Day = {
  date: string;
  /** GW. Below nothing, it's going abroad or filling something up. */
  made: Record<Made, number[]>;
  /** GW that came out of store, without what went in at the same time taken off, as it is in `made` */
  gave: Stores;
  /** £/MWh, on the market for power later the same day */
  price: number[];
  /** £/MWh, for anyone who generated or used a different amount from what they'd said */
  system: number[];
  /** What the grid's operator paid people to change what they were doing: GWh, and £m */
  grid: { windOff: number; windPaid: number; gasOn: number; gasPaid: number; total: number };
  /** GW of wind each hour, as forecast at teatime the day before */
  forecast: number[];
};

/** The wind that's forecast for a day that's still to come. */
export type Forecast = Pick<Day, "date" | "forecast"> & { published: string };

/** What a day's power can be added up from */
export type Power = Pick<Day, "made" | "gave">;

/** A day as Elexon has it, which counts batteries and pumped hydro in with the rest. */
export type Fetched = Omit<Day, "made" | "gave"> & { made: Omit<Day["made"], keyof Stores> };

/**
 * Takes batteries and pumped hydro out of the rest, and gives them a line each. Elexon's figure for the rest
 * has what pumped hydro uses to pump taken off it, but not what batteries use to fill up.
 */
export const withStores = (
  made: Fetched["made"],
  { net, gave }: { net: Stores; gave: Stores },
): Power => ({
  made: {
    ...made,
    ...net,
    other: made.other.map((gw, i) =>
      Math.max(0, Number((gw - net.pumped[i] - gave.battery[i]).toFixed(2))),
    ),
  },
  gave,
});

/** GW from it in each half hour, whatever went the other way in the meantime. */
const out = (d: Power, m: Made) =>
  isStored(m) ? d.gave[m] : d.made[m].map((gw) => Math.max(0, gw));
/** GW that went the other way in each half hour. */
const back = (d: Power, m: Made) => out(d, m).map((gw, i) => Math.max(0, gw - d.made[m][i]));

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
export const mean = (all: number[]) => sum(all) / all.length;

/** GW from each, and GW going the other way, at every step along a chart. */
export type Flows = Record<"from" | "to", Record<Made, number[]>>;
const each = (of: (m: Made) => number[]) =>
  Object.fromEntries(MADE.map((m) => [m, of(m)])) as Record<Made, number[]>;
/** By the half hour. */
export const flowsIn = (d: Power): Flows => ({
  from: each((m) => out(d, m)),
  to: each((m) => back(d, m)),
});
/** By the day, as the average over each. */
export const flowsOver = (days: Power[]): Flows => ({
  from: each((m) => days.map((d) => mean(out(d, m)))),
  to: each((m) => days.map((d) => mean(back(d, m)))),
});

/** The same, with each step evened out over the three either side of it. */
export const evened = ({ from, to }: Flows): Flows => {
  const even = (way: Flows["from"]) =>
    each((m) => way[m].map((_, i) => mean(way[m].slice(Math.max(0, i - 3), i + 4))));
  return { from: even(from), to: even(to) };
};

/** GWh over the day. What went abroad, or on filling something up, isn't taken off. */
export const gwh = (d: Power, what: Made) => sum(out(d, what)) / 2;
export const allGwh = (d: Power) => MADE.reduce((n, m) => n + gwh(d, m), 0);
export const share = (d: Power, what: Made) => gwh(d, what) / allGwh(d);
/** GWh of wind, as forecast the day before. */
export const forecastGwh = (d: Pick<Day, "forecast">) => sum(d.forecast);

/** The day's average price, £/MWh. */
export const average = (d: Pick<Day, "price">) => mean(d.price);
/** The average over a run of days, every half hour counting the same. */
export const averageOver = (days: Day[]) => mean(days.flatMap((d) => d.price));
/** What each MWh of it fetched over a run of days: the price in each half hour, counted by how much was generated in it. */
export function earnedOver(days: Day[], what: Made) {
  let [paid, all] = [0, 0];
  for (const d of days) {
    for (const [i, gw] of out(d, what).entries()) {
      all += gw;
      paid += gw * d.price[i];
    }
  }
  return all ? paid / all : 0;
}
export const earned = (d: Day, what: Made) => earnedOver([d], what);

/** 5:30pm, for a half hour of the day. */
export function clock(half: number) {
  const h = Math.floor(half / 2) % 24;
  return `${h % 12 || 12}${half % 2 ? ":30" : ""}${h < 12 ? "am" : "pm"}`;
}
const WHEN = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
export const dayName = (date: string) => WHEN.format(new Date(`${date}T00:00Z`)).replace(",", "");
export const weekday = (date: string) => dayName(date).split(" ")[0];
