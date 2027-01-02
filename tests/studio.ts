import type { Page } from "@playwright/test";

/** Unfolds expiry, use limit, code and note. */
export async function moreOptions(page: Page) {
  if (
    !(await page
      .locator(".options")
      .getAttribute("open")
      .then((v) => v !== null))
  )
    await page.getByText("More options").click();
}
/** Opens Templates, Profiles or Erase my data. */
export async function saved(page: Page, name: string) {
  await page.getByText("Saved", { exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
}
