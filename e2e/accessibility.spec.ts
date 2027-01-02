import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { daysAfter } from "../lib/daily";
import { weeks } from "../lib/week";
import { aDayOfItsOwn, days, last } from "./days";

const challenge = `/week?week=${days[weeks(days)[0]].date}&beat=300`;

/** Every page, light and dark, against the accessibility rules a machine can check. */
const PAGES = ["/", "/week", "/why", "/map", "/charts", "/about", challenge];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });
    test.beforeEach(async ({ page }) => {
      await aDayOfItsOwn(page);
      // Somebody who's been playing sees everything there is to see
      await page.addInitScript(
        (calls) => localStorage.setItem("grid-game.calls", calls),
        JSON.stringify(
          Object.fromEntries(
            [-2, -1, 0, 1].map((n) => [daysAfter(last.date, n), { wind: 250, price: 90 }]),
          ),
        ),
      );
    });
    for (const path of PAGES) {
      test(`${path === challenge ? "a challenge" : path} has nothing for a screen reader or a keyboard to trip on`, async ({
        page,
      }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        // Most of a page comes after its heading, once what it's made from has been fetched
        await page.waitForLoadState("networkidle");
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze();
        const found = violations.flatMap((v) =>
          v.nodes.map((n) => `${v.id}: ${v.help} ${n.target.join(" ")}`),
        );
        expect(found).toEqual([]);
      });
    }
  });
}
