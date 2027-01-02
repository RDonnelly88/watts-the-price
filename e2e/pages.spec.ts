import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import type { Stations } from "../lib/station";
import { aDayOfItsOwn } from "./days";

const { all: stations } = JSON.parse(readFileSync("public/days/stations.json", "utf8")) as Stations;
const farm = stations.find((s) => s.kind === "wind")!;

test.beforeEach(async ({ page }) => {
  await aDayOfItsOwn(page);
});

test("every page can be got to from the tabs, and fits the screen", async ({ page }) => {
  await page.goto("/");
  const tabs = page.getByRole("navigation", { name: "Pages" });
  for (const [name, heading] of [
    ["Why", "Why prices move"],
    ["Map", "Map"],
    ["Charts", "Charts"],
    ["About", "About"],
  ]) {
    await tabs.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(tabs.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});

test("charts the power, the price and the batteries, for today, a day and the year", async ({
  page,
}) => {
  await page.goto("/charts");
  for (const span of ["Today so far", "A day", "The year"]) {
    await page.getByRole("button", { name: span, exact: true }).click();
    for (const chart of [
      "What generated the power, GW",
      "What power cost, £ a MWh",
      "Batteries and pumped hydro, GW",
    ]) {
      await expect(
        page.getByRole("figure").filter({ hasText: chart }).getByRole("img"),
        `${chart} over ${span}`,
      ).toBeVisible();
    }
  }
});

test("shows wind, sun and the duck against the price", async ({ page }) => {
  await page.goto("/why");
  for (const name of ["Wind", "Sun"]) {
    const most = page.getByRole("group", { name, exact: true }).getByRole("button").last();
    await most.click();
    await expect(most).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/% of the time\. Half of those were between/)).toBeVisible();
    await most.click();
  }
  await page
    .getByRole("group", { name: "Which kind" })
    .getByRole("button", { name: "Nuclear" })
    .click();
  await expect(
    page.getByRole("img", { name: /^Nuclear over the year, from its most to its least/ }),
  ).toBeVisible();
  const duck = page.getByRole("img", { name: /^An average day in/ });
  const before = await duck.getAttribute("aria-label");
  await page.getByRole("slider", { name: "An average day in" }).press("End");
  await expect(duck).not.toHaveAttribute("aria-label", before!);
});

test("zooms the map, drags it about, and stays there from day to day", async ({ page }) => {
  await page.goto("/map");
  await page.getByRole("button", { name: "A day", exact: true }).click();
  const map = page.getByRole("img", { name: /^Map of/ });
  const view = async () => (await map.getAttribute("viewBox"))!.split(" ").map(Number);
  const all = await view();
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeDisabled();

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => (await view())[2]).toBe(all[2] / 2);
  const near = await view();
  const box = (await map.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, Math.max(box.y, 0) + 120];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y + 40, { steps: 4 });
  await page.mouse.up();
  const moved = await view();
  expect(moved[0]).toBeCloseTo(near[0] + (60 * near[2]) / box.width, 0);
  expect(moved[1]).toBeCloseTo(near[1] - (40 * near[2]) / box.width, 0);

  await page.getByRole("button", { name: "The day before" }).click();
  await expect(map).toBeVisible();
  expect(await view()).toEqual(moved);

  await page.getByRole("button", { name: "Show all of it" }).click();
  await expect.poll(view).toEqual(all);
});

test("shows a past day on the map, station by station", async ({ page }) => {
  await page.goto("/map");
  await page.getByRole("button", { name: "A day", exact: true }).click();
  await page.getByLabel("Find one").selectOption({ label: farm.name });
  await expect(page.getByText(/^Over the year it generated [\d,]+ GWh/)).toBeVisible();
  // Everybody gets the same in any one half hour, so there's no moving what they earned through the day
  await expect(page.getByRole("slider", { name: "Time of day" })).toBeVisible();
  await page.getByRole("button", { name: "Earned (GWA)" }).click();
  await expect(page.getByRole("slider", { name: "Time of day" })).toHaveCount(0);
});

test("keeps to the same day from the map to the charts", async ({ page }) => {
  await page.goto("/map");
  await page.getByRole("button", { name: "A day", exact: true }).click();
  await page.getByRole("button", { name: "The day before" }).click();
  const date = await page.getByLabel("Which day").inputValue();
  await page.getByRole("link", { name: "See its charts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Charts" })).toBeVisible();
  await expect(page.getByLabel("Which day")).toHaveValue(date);
});
