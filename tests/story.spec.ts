import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("maskpay_vault_seen", "1"),
  );
});

// Let native anchor navigation finish before setting an exact scroll position.
// An in-flight smooth scroll can otherwise move the page after scrollTo().
async function openStory(page: Page) {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.locator(".hero-actions a[href='#how']").click();
  await expect(page.locator(".story-view.ready")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("#how")
        .evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
    )
    .toBeLessThan(1);
}

async function scrub(page: Page, chapter: number) {
  await page.locator("#how").evaluate((section: HTMLElement, n) => {
    const distance =
      section.offsetHeight -
      section.querySelector<HTMLElement>(".story-view")!.offsetHeight;
    window.scrollTo({
      top:
        section.getBoundingClientRect().top +
        window.scrollY +
        (distance * n) / 3,
      behavior: "instant",
    });
  }, chapter);
  await expect
    .poll(() =>
      page
        .locator(".story-view")
        .evaluate((el) => Number(el.style.getPropertyValue("--progress"))),
    )
    .toBeCloseTo(chapter / 3, 2);
}

test("X-ray follows the pointer and keyboard users can pin and dismiss the demo", async ({
  page,
}) => {
  await page.goto("/");
  const control = page.getByRole("button", { name: "X-ray demo" });
  const lens = page.locator(".lens");
  await expect(lens).toBeHidden();
  await control.hover({ position: { x: 90, y: 130 } });
  await expect(lens).toBeVisible();
  await expect(lens).toContainText("sample@upi");
  const start = (await lens.boundingBox())!;
  await control.hover({ position: { x: 190, y: 185 } });
  await expect
    .poll(async () => (await lens.boundingBox())!.x)
    .toBeGreaterThan(start.x + 40);
  await page.mouse.move(10, 10);
  await expect(lens).toBeHidden();
  await control.focus();
  await page.keyboard.press("Enter");
  await expect(control).toHaveAttribute("aria-pressed", "true");
  await expect(lens).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lens).toBeHidden();
});

test("scroll separates the plates, burns the code and reconstructs it in either direction", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { value: 8 });
  });
  await openStory(page);
  const layer = page.locator(".code-glass");
  const pixels = () =>
    page.locator(".code-glass canvas").evaluate((cv: HTMLCanvasElement) => {
      const ctx = cv.getContext("2d")!;
      return ctx
        .getImageData(0, 0, cv.width, cv.height)
        .data.some((v) => v !== 0);
    });
  await scrub(page, 0);
  await expect.poll(pixels).toBe(true);
  const start = await layer.evaluate((el) => getComputedStyle(el).transform);
  await scrub(page, 0.45);
  await expect(page.locator(".chamber .flux")).toBeVisible();
  await expect(layer).not.toHaveCSS("transform", start);
  await scrub(page, 1);
  await expect(page.locator(".assembly .shield")).toHaveCSS("opacity", "1");
  await scrub(page, 2);
  await expect.poll(pixels).toBe(false);
  await expect(page.locator(".terminated")).toHaveCSS("opacity", "1");
  await scrub(page, 3);
  await expect.poll(pixels).toBe(true);
  await expect(page.getByRole("link", { name: "Create a pass" })).toBeVisible();
  await scrub(page, 0);
  await expect(layer).toHaveCSS("transform", start);
});

test("a two-core device skips ambient particles but keeps chapter navigation", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 2 }),
  );
  await openStory(page);
  await scrub(page, 1);
  await expect(page.locator(".chamber .flux")).toBeHidden();
  await expect(page.locator(".assembly .shield")).toHaveCSS("opacity", "1");
});

test("paused motion holds the pass still between chapter stops", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Pause animations" }).click();
  await expect(page.locator(".scene .flux")).toBeHidden();
  await page.locator(".xray").hover();
  await expect(page.locator(".lens")).toBeHidden();
  await page.getByRole("button", { name: "Sealed" }).click();
  await expect(page.locator(".story-view")).toHaveCSS("--depth", "0cqw");
  await expect(page.getByRole("button", { name: "Sealed" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test.describe("touch", () => {
  test.use({
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: true,
  });
  test("tap to compare without blocking mobile chapter controls", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator(".scene .flux")).toBeHidden();
    await page.locator(".lens-toggle").tap();
    await expect(page.locator(".lens")).toBeVisible();
    await page.locator(".lens-toggle").tap();
    await expect(page.locator(".lens")).toBeHidden();
    await page.locator(".hero-actions .light").tap();
    for (const label of ["Sealed", "Burned", "Renewed", "Exposed"]) {
      const button = page.getByRole("button", { name: label, exact: true });
      await button.tap();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".story-text")).toBeInViewport({ ratio: 0.99 });
    }
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  });
});
