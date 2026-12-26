import { test, expect, type Page } from "@playwright/test";
import jsQR from "jsqr";
import sharp from "sharp";

const ready = (page: Page) =>
  expect(page.locator(".film")).toHaveAttribute("data-ready", "", {
    timeout: 30000,
  });
const end = (page: Page) =>
  page.evaluate(() => {
    const film = document.querySelector<HTMLElement>(".film")!;
    scrollTo({ top: film.offsetHeight - innerHeight, behavior: "instant" });
  });
// Softened a little, the way a phone camera sees a screen.
async function scan(page: Page) {
  const { width, height } = page.viewportSize()!;
  const half = Math.floor(width / 2);
  const { data, info } = await sharp(await page.screenshot())
    .extract({ left: half, top: 0, width: width - half, height })
    .blur(1.6)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? "";
}

/** Test machines often have no GPU. Let the film run there, only slower. */
const allowSlow3D = (page: Page) =>
  page.addInitScript(() => {
    const open = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: object,
    ) {
      return open.call(this, type, {
        ...options,
        failIfMajorPerformanceCaveat: false,
      });
    } as typeof open;
    const read = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      const value = read.call(this, name);
      return /swiftshader|llvmpipe/i.test(String(value)) ? "Test GPU" : value;
    };
  });

test("the headline and button work before any 3D arrives", async ({ page }) => {
  // Built files have hashed names, so find the 3D code by its content.
  let blocked = 0;
  await page.route("**/*.js", async (route) => {
    const response = await route.fetch();
    if (!(await response.text()).includes("WebGLRenderer"))
      return route.fulfill({ response });
    blocked++;
    await route.abort();
  });
  await page.goto("/");
  await expect.poll(() => blocked).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "A UPI QR you can switch off.",
  );
  await expect(page.locator(".stage img")).toBeVisible();
  await page
    .locator(".stop")
    .first()
    .getByRole("link", { name: "Make my QR" })
    .click();
  await expect(page).toHaveURL(/dashboard/);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
test("the last board is a real QR that opens the studio, with no page errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await allowSlow3D(page);
  await page.goto("/");
  await ready(page);
  await end(page);
  await expect
    .poll(() => scan(page), { timeout: 30000 })
    .toBe("https://maskpay-umber.vercel.app/dashboard");
  expect(errors).toEqual([]);
});
test("turning motion off is remembered and every stop stays readable", async ({
  page,
}) => {
  await allowSlow3D(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Motion on" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Motion off" }),
  ).toHaveAttribute("aria-pressed", "false");
  await ready(page);
  await end(page);
  await expect
    .poll(() => scan(page), { timeout: 30000 })
    .toContain("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Now make yours." }),
  ).toBeInViewport();
});
test("motion is on by default everywhere, and switching it off sticks", async ({
  page,
}) => {
  await allowSlow3D(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await ready(page);
  await expect(page.locator(".film")).toHaveAttribute("data-motion", "true");
  await page.getByRole("button", { name: "Motion on" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Motion off" })).toBeVisible();
  await expect(page.locator(".film")).toHaveAttribute("data-motion", "false");
});
test("text enters, holds and leaves with the scroll, in both directions", async ({
  page,
}) => {
  await allowSlow3D(page);
  await page.goto("/");
  await ready(page);
  const at = (stop: number, screens = 0) =>
    page.evaluate(
      ([i, more]) => {
        const box = document
          .querySelectorAll(".stop")
          [i].getBoundingClientRect();
        const middle = (box.height - innerHeight) / 2;
        scrollTo({
          top: box.top + scrollY + middle + more * innerHeight,
          behavior: "instant",
        });
      },
      [stop, screens],
    );
  const text = page.locator(".stop").nth(2).locator("p");
  await expect(page.locator(".line").first()).toBeAttached();
  await at(2);
  await expect(text).toBeInViewport();
  await expect(text).toHaveCSS("opacity", "1");
  await at(2, 0.9);
  await expect(text).toHaveCSS("opacity", "0");
  await at(4);
  await at(2);
  await expect(text).toHaveCSS("opacity", "1");
  await at(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
});
test("without WebGL the still image stays", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await page.waitForTimeout(2500);
  await expect(page.locator(".film")).not.toHaveAttribute("data-ready", "");
  await expect(page.locator(".stage img")).toBeVisible();
});
test("without a GPU the still image stays and the button answers at once", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const read = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      // UNMASKED_RENDERER_WEBGL
      return name === 0x9246 ? "Google SwiftShader" : read.call(this, name);
    };
  });
  await page.goto("/");
  await page.waitForTimeout(2500);
  await expect(page.locator(".film")).not.toHaveAttribute("data-ready", "");
  await expect(page.locator(".stage img")).toBeVisible();
  await page
    .locator(".stop")
    .first()
    .getByRole("link", { name: "Make my QR" })
    .click({ timeout: 2000 });
  await expect(page).toHaveURL(/dashboard/);
});
test("Hindi page fits a small phone and links back to English", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/hi");
  await expect(page.locator(".landing")).toHaveAttribute("lang", "hi");
  await expect(
    page.getByRole("link", { name: "मेरा QR बनाएँ" }).first(),
  ).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "switch off",
  );
});
