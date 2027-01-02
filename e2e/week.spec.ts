import { expect, test } from "@playwright/test";

test("plays a whole week, and remembers the score", async ({ page }) => {
  await page.goto("/week");
  await page.getByRole("button", { name: "Any old week" }).click();
  for (let night = 1; night <= 7; night++) {
    await expect(page.getByText(`Night ${night} of 7`)).toBeVisible();
    await page.getByRole("button", { name: "Lock it in" }).click();
  }
  await expect(page.getByText("Week done")).toBeVisible();
  await page.getByRole("button", { name: "Play another week" }).click();
  await expect(page.getByText("Your best week so far")).toBeVisible();
});
