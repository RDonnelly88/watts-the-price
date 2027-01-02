import { expect, test, type Page } from "@playwright/test";

import { weeks } from "../lib/week";
import { days } from "./days";

const [first, second] = weeks(days).map((start) => days[start].date);

async function playWeek(page: Page) {
  for (let night = 1; night <= 7; night++) {
    await expect(page.getByText(`Night ${night} of 7`)).toBeVisible();
    await page.getByRole("button", { name: "Lock it in" }).click();
  }
  await expect(page.getByText("Week done")).toBeVisible();
}

test("a week sent to somebody else is theirs to beat, and then the two are side by side", async ({
  page,
  context,
  browser,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/week");
  await page.getByRole("button", { name: "Any old week" }).click();
  await playWeek(page);
  await expect(page.getByRole("region", { name: "Head to head" })).toHaveCount(0);
  await page.getByRole("button", { name: "Beat my score" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const link = (await page.evaluate(() => navigator.clipboard.readText())).split("\n").at(-1)!;

  const theirs = await browser.newPage();
  await theirs.goto(link);
  await expect(theirs.getByRole("heading", { level: 1, name: /^\d+ to beat$/ })).toBeVisible();
  await theirs.getByRole("button", { name: "Take it on" }).click();
  // It's still a challenge after they've been away and come back
  await expect(theirs.getByText(/of \d+ to beat/)).toBeVisible();
  await theirs.reload();
  await expect(theirs.getByText(/of \d+ to beat/)).toBeVisible();
  await playWeek(theirs);
  // The same calls on the same week
  await expect(theirs.getByRole("region", { name: "Head to head" })).toContainText("A draw.");
  await theirs.close();
});

test("one that turns up in the middle of a week asks before giving it up", async ({ page }) => {
  await page.goto(`/week?week=${first}&beat=300`);
  await page.getByRole("button", { name: "Take it on" }).click();
  await page.getByRole("button", { name: "Lock it in" }).click();
  await expect(page.getByText("Night 2 of 7")).toBeVisible();

  await page.goto(`/week?week=${second}&beat=400`);
  await expect(page.getByText("You’re part way through a week.")).toBeVisible();
  await page.getByRole("button", { name: "Keep my own week" }).click();
  await expect(page.getByText("Night 2 of 7")).toBeVisible();
  await expect(page.getByText("of 300 to beat")).toBeVisible();

  // Once it's been answered it isn't asked again
  await page.reload();
  await expect(page.getByText("Night 2 of 7")).toBeVisible();
});

test("one for a week that’s no longer kept says so", async ({ page }) => {
  await page.goto("/week?week=2020-01-01&beat=300");
  await expect(page.getByText("That week’s blown away.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Any old week" })).toBeVisible();
});

test("one sent when the week was at the front page’s address still gets there", async ({
  page,
}) => {
  await page.goto(`/?week=${first}&beat=300`);
  await expect(page.getByRole("heading", { level: 1, name: "300 to beat" })).toBeVisible();
  await expect(page).toHaveURL(/\/week\?/);
});
