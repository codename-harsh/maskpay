import { test, expect } from "@playwright/test";

test("small screens receive a local film with an offline graphics fallback", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "deviceMemory", { value: 8 });
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 });
  });
  await page.route("**/vault-mobile.mp4", (route) => route.abort());
  const request = page.waitForRequest("**/vault-mobile.mp4");
  await page.goto("/");
  await request;
  await expect(page.locator("dialog.intro")).toHaveAttribute("data-mode", "light");
  await expect(page.locator(".miniature .pattern")).toBeVisible();
  const room = page.locator(".vault-hall");
  await expect.poll(async () => {
    const box = await room.boundingBox();
    return Math.abs((box?.x ?? 0) - 195);
  }).toBeLessThan(2);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.intro")).toBeHidden();
  await expect(room).toHaveCSS("transform", "none");
});

test("the first visit is skippable and replay stays optional after reload", async ({
  page,
}) => {
  await page.goto("/");
  const intro = page.locator("dialog.intro");
  await expect(intro).toBeVisible();
  await page.getByRole("button", { name: "Skip intro" }).click();
  await expect(intro).toBeHidden();
  await expect(page.getByRole("link", { name: "Mask my QR" })).toBeVisible();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(intro).toBeHidden();
  await page.getByRole("button", { name: "Replay intro" }).click();
  await expect(intro).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(intro).toBeHidden();
  await expect(page.locator(".intro canvas")).toHaveCount(0);
});

test("a low-memory phone masks the example without loading a WebGL scene", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "deviceMemory", { value: 2 }),
  );
  await page.goto("/");
  const intro = page.locator("dialog.intro");
  await expect(intro).toHaveAttribute("data-mode", "light");
  await expect(intro.locator("canvas")).toHaveCount(0);
  await expect(intro.locator("output")).toHaveText("sample@upi");
  await expect(intro.locator("output")).toHaveText("••••••@upi");
  await expect(intro).toBeHidden({ timeout: 6000 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await expect(page.locator(".scene")).toBeVisible();
});

test("motion preferences and deep links bypass the intro", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("dialog.intro")).toBeHidden();
  await expect(page.locator(".replay")).toBeHidden();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?section=faq#faq");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("dialog.intro")).toBeHidden();
  expect(
    await page.evaluate(() => localStorage.getItem("maskpay_vault_seen")),
  ).toBeNull();
});
