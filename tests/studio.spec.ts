import { test, expect } from "@playwright/test";
import QRCode from "qrcode";
import jsQR from "jsqr";
import sharp from "sharp";

test("tabs, pinned shortcuts and installed apps have usable icons", async ({
  page,
  request,
}) => {
  await page.goto("/");
  for (const rel of ["icon", "apple-touch-icon", "mask-icon", "manifest"]) {
    const links = await page.locator(`link[rel="${rel}"]`).all();
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const href = await link.getAttribute("href");
      const response = await request.get(href!);
      expect(response.status()).toBe(200);
      if (rel === "manifest") {
        const manifest = await response.json();
        expect(manifest.short_name).toBe("MaskPay");
        for (const icon of manifest.icons) {
          const asset = await request.get(icon.src);
          expect(asset.status()).toBe(200);
          const { width, height } = await sharp(await asset.body()).metadata();
          expect(icon.sizes).toBe(width + "x" + height);
        }
      } else {
        expect(response.headers()["content-type"]).toMatch(/^image\//);
      }
    }
  }
  const ico = await (await request.get("/favicon.ico")).body();
  expect(ico.readUInt16LE(2)).toBe(1);
  const count = ico.readUInt16LE(4);
  expect(Array.from({ length: count }, (_, i) => ico[6 + 16 * i])).toEqual([
    16, 32, 48,
  ]);
});

test("upload, download, rotate and revoke across browser sessions", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Mask my QR" }).click();
  const sample = await QRCode.toBuffer(
    "upi://pay?pa=demo%40bank&pn=River%20Cafe&am=12.50&cu=INR",
    { width: 560 },
  );
  await page
    .getByLabel("QR image")
    .setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: sample });
  await expect(page.getByLabel("UPI ID")).toHaveValue("demo@bank");
  await expect(page.getByLabel("Display name")).toHaveValue("River Cafe");
  await page.getByLabel("Use limit").selectOption("1");
  await page.getByRole("button", { name: "Create masked QR" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG" }).click();
  const path = await (await download).path();
  const { data, info } = await sharp(path)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const link = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  expect(link).toMatch(/^https?:\/\/[^/]+\/pay\/[\w-]{32}\.[\w-]{32}$/);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(link);
  const payer = await browser.newPage();
  await payer.goto(link + "?pa=other@bank&am=1");
  await expect(payer.getByText("River Cafe")).toBeVisible();
  await expect(payer.locator("body")).not.toContainText("demo@bank");
  await payer.reload();
  await payer.getByRole("button", { name: "Continue to UPI" }).click();
  const uri = await payer
    .getByRole("link", { name: "Open UPI app" })
    .getAttribute("href");
  expect(new URL(uri!).searchParams.get("pa")).toBe("demo@bank");
  expect(new URL(uri!).searchParams.get("am")).toBe("12.50");
  await payer.reload();
  await expect(payer.getByText(/reached its use limit/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Recent passes/ }).click();
  await page.getByRole("button", { name: /River Cafe/ }).click();
  await expect(page.getByText(/reached its use limit/)).toBeVisible();
  await page.getByLabel("UPI ID").fill("test@bank");
  await page.getByLabel("Display name").fill("New request");
  await page.getByRole("button", { name: "Create masked QR" }).click();
  const token = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem("maskpay_passes_v3")!)[0].token,
    );
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  const first = await token();
  await page.getByRole("button", { name: "Replace" }).click();
  await page.getByRole("button", { name: "Confirm rotate" }).click();
  await expect.poll(token).not.toBe(first);
  const second = await token();
  await payer.goto(new URL("/pay/" + first, link).href);
  await expect(payer.getByText("Pass unavailable")).toBeVisible();
  await payer.goto(new URL("/pay/" + second, link).href);
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await page.getByRole("button", { name: "Confirm revoke" }).click();
  await expect(page.getByText(/Pass revoked\. The old/)).toBeVisible();
  await expect(page.locator(".draft-qr")).toHaveText("Pass revoked");
  await expect(page.locator("canvas.burn")).toHaveCount(0);
  await payer.getByRole("button", { name: "Continue to UPI" }).click();
  await expect(payer.locator("section").getByRole("alert")).toContainText(
    "revoked",
  );
  await payer.close();
});
test("mobile layout, profiles, split and direct output", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page
    .locator("header")
    .getByRole("link", { name: "Open studio" })
    .click();
  await page.getByLabel("UPI ID").fill("person@bank");
  await page.getByLabel("Display name").fill("Riverside");
  await page.getByRole("button", { name: "Save profile locally" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Profiles" }).click();
  await page.getByRole("button", { name: /^Riverside/ }).click();
  await page.getByRole("button", { name: "Split bill" }).click();
  await page.getByLabel("Bill total").fill("100");
  await page.getByLabel("People").fill("3");
  await page.getByText("Apply split").click();
  await expect(page.getByLabel("Amount (₹)")).toHaveValue("33.34");
  await expect(page.getByLabel("Use limit")).toHaveValue("3");
  await page.getByRole("button", { name: "Direct UPI" }).click();
  await page.getByRole("button", { name: "Create direct QR" }).click();
  await expect(page.getByText("Copy UPI URI")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
test("landing controls, keyboard navigation, reduced motion and unsupported QR", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Pause animations" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-paused", "");
  await page.getByRole("button", { name: "Resume animations" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("header").getByText("How it works").click();
  for (const name of ["Sealed", "Burned", "Renewed"]) {
    const chapter = page.getByRole("button", { name });
    await chapter.click();
    await expect(chapter).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("link", { name: "Create a pass" }).click();
  const invalid = await QRCode.toBuffer("https://example.com/", { width: 420 });
  await page
    .getByLabel("QR image")
    .setInputFiles({ name: "web.png", mimeType: "image/png", buffer: invalid });
  await expect(page.getByText(/Use a UPI payment QR/)).toBeVisible();
  await page.getByRole("button", { name: "Profiles" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  expect(errors).toEqual([]);
});
