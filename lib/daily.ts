import { average, forecastGwh, type Day } from "./day";
import { NAME } from "./site";
import type { Store } from "./store";
import { num, pounds } from "./units";
import { FULL, readCall, settle, type Call, type Settled } from "./week";

/*
 * One call a day, on tomorrow. It can be changed until tomorrow starts, in London. It's settled once that
 * day's in with the rest, which is the morning after it's over.
 */

/** By the day they're for. */
export type Calls = Record<string, Call>;

const DATE = /^\d{4}-\d\d-\d\d$/;
/** Saved calls, without any that can't be read. */
export function readCalls(v: unknown): Calls | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return Object.fromEntries(
    Object.entries(v).flatMap(([date, saved]) => {
      const call = DATE.test(date) ? readCall(saved) : null;
      return call ? [[date, call]] : [];
    }),
  );
}
export const CALLS: Store<Calls> = { key: "grid-game.calls", read: readCalls, initial: {} };

const LONDON = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** The date in London, and how many minutes there are left of it. */
export function londonNow(now: Date) {
  const of = Object.fromEntries(LONDON.formatToParts(now).map((p) => [p.type, p.value]));
  return {
    date: `${of.year}-${of.month}-${of.day}`,
    left: 24 * 60 - Number(of.hour) * 60 - Number(of.minute),
  };
}
export const daysAfter = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);

/** 3 hours, or 40 minutes. */
export function howLong(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const [n, of] = hours ? [hours, "hour"] : [minutes, "minute"];
  return `${n} ${of}${n === 1 ? "" : "s"}`;
}

/** A call that's been settled, next to what you'd have got for going with the forecast and the day before's price. */
export type Done = {
  date: string;
  day: Day;
  before: Day;
  call: Call;
  mine: Settled;
  easy: Settled;
};

/** Every call there's a day for, the latest first. */
export const settled = (days: Day[], calls: Calls): Done[] =>
  days
    .flatMap((day, i): Done[] => {
      const call = calls[day.date] as Call | undefined;
      const before = days.at(i - 1);
      if (!call || !before || !i) return [];
      return [
        {
          date: day.date,
          day,
          before,
          call,
          mine: settle(day, call),
          easy: settle(day, { wind: forecastGwh(day), price: average(before) }),
        },
      ];
    })
    .toReversed();

/** Calls on days that have started, or finished, and aren't in yet. */
export const waiting = (days: Day[], calls: Calls, today: string) => {
  const last = days[days.length - 1].date;
  return Object.keys(calls)
    .filter((date) => date > last && date <= today)
    .toSorted();
};

/** How many days in a row there's been a call for, up to tomorrow if that's in and today if it isn't. */
export function streak(calls: Calls, today: string) {
  const tomorrow = daysAfter(today, 1);
  let date = tomorrow in calls ? tomorrow : today;
  let n = 0;
  for (; date in calls; date = daysAfter(date, -1)) n++;
  return n;
}

const SHORT = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export const shortDay = (date: string) => SHORT.format(new Date(`${date}T00:00Z`)).replace(",", "");

export const shareDay = ({ date, call, mine }: Done, site: string) =>
  [
    `${NAME}, ${shortDay(date)}: ${mine.total} out of ${FULL * 2}`,
    `Wind: said ${num(call.wind)} GWh, got ${num(mine.wind)}`,
    `Price: said ${pounds(call.price)}, got ${pounds(mine.price)}`,
    site,
  ].join("\n");
