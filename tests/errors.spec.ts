import { test, expect, type Page } from "@playwright/test";
import { saved } from "./studio";

/** Breaks the page from inside, when it starts to listen for `event`. */
const crash = (page: Page, event: string, times: number) =>
  page.addInitScript(
    ([event, times]) => {
      const listen = window.addEventListener;
      let left = sessionStorage.getItem("crashed") ? 0 : Number(times);
      window.addEventListener = function (
        this: Window,
        ...args: Parameters<typeof listen>
      ) {
        if (args[0] === event && left > 0) {
          left--;
          sessionStorage.setItem("crashed", "1");
          throw new Error("secret@invalid");
        }
        return listen.apply(this, args);
      } as typeof listen;
    },
    [event, times] as const,
  );
const stopped = (page: Page) =>
  page.getByRole("heading", { name: "This page stopped working" });

test("an unknown address says so and leads to the studio", async ({ page }) => {
  const response = await page.goto("/nothing-here");
  expect(response!.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found | MaskPay");
  await expect(page.getByRole("img", { name: "404" })).toBeVisible();
  await page.getByRole("link", { name: "Make a QR" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Make a QR");
});
for (const path of ["/pay", "/room"])
  test(`a crash on ${path} warns about paying twice and keeps the link`, async ({
    page,
  }) => {
    await crash(page, "hashchange", 1);
    await page.goto(path + "#made.up");
    await expect(stopped(page)).toBeVisible();
    await expect(page.getByRole("alert").first()).toContainText("pay twice");
    await expect(page.locator('p[lang="hi"]')).toContainText("दो बार भुगतान");
    await expect(page.getByText("secret@invalid")).toHaveCount(0);
    await page.getByRole("button", { name: "Load again" }).click();
    await expect(stopped(page)).toBeHidden();
    await expect(page.locator("main.payment")).toBeVisible();
    expect(new URL(page.url()).hash).toBe("#made.up");
  });
test("a crash in the studio recovers, with saved profiles intact", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "maskpay_personas_v2",
      JSON.stringify([{ alias: "Demo", vpa: "demo@invalid" }]),
    ),
  );
  await crash(page, "storage", 1);
  await page.goto("/dashboard");
  await expect(stopped(page)).toBeVisible();
  await expect(page.getByText("already shared are not affected")).toBeVisible();
  await page.getByRole("button", { name: "Load again" }).click();
  await saved(page, "Profiles");
  await expect(page.getByText("Demo", { exact: true })).toBeVisible();
});
test("a crash in the layout still gets a styled page", async ({ page }) => {
  await crash(page, "storage", 99);
  await page.goto("/pay");
  await expect(stopped(page)).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("margin", "0px");
  await page.getByRole("button", { name: "Load again" }).click();
  await expect(page.locator("main.payment")).toBeVisible();
});
