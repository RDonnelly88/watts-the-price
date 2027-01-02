import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { daysAfter } from "../lib/daily";
import { MADE, type Day, type Forecast } from "../lib/day";
import type { Live } from "../lib/station";

export const days = JSON.parse(readFileSync("public/days/days.json", "utf8")) as Day[];
export const last = days[days.length - 1];
/** The day after the last one that's in, which is when people are playing */
export const today = daysAfter(last.date, 1);
export const tomorrow = daysAfter(today, 1);

const SO_FAR = 25;
const each = (n: number) => new Array<number>(SO_FAR).fill(n);
const GW = { wind: 9.1, solar: 2, nuclear: 4.2, gas: 6.2, battery: -0.8, abroad: 3, other: 3 };
const LIVE: Live = {
  at: `${today}T12:10:00.000Z`,
  date: today,
  price: each(90),
  system: each(95),
  made: Object.fromEntries(
    MADE.map((m) => [m, each((GW as Partial<Record<string, number>>)[m] ?? 0)]),
  ) as Day["made"],
  gave: { pumped: each(0), battery: each(0.1) },
  all: { 1: { mw: each(120), about: true } },
};
const forecast = (date: string): Forecast => ({
  date,
  published: `${today}T08:30:00Z`,
  forecast: new Array<number>(24).fill(10),
});

/** What's really happening changes, so a test has a day of its own: noon on the day after the last one that's in. */
export async function aDayOfItsOwn(page: Page) {
  await page.clock.setFixedTime(new Date(`${today}T12:10:00Z`));
  await page.route("**/now", (r) => r.fulfill({ json: LIVE }));
  await page.route("**/forecast/*", (r) =>
    r.fulfill({ json: forecast(r.request().url().split("/").at(-1)!) }),
  );
}
