import { test, expect } from "@playwright/test";
import QRCode from "qrcode";
import jsQR from "jsqr";
import sharp from "sharp";
import { moreOptions, saved } from "./studio";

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
  await page
    .locator(".stop")
    .first()
    .getByRole("link", { name: "Make my QR" })
    .click();
  const sample = await QRCode.toBuffer(
    "upi://pay?pa=demo%40bank&pn=River%20Cafe&am=12.50&cu=INR",
    { width: 560 },
  );
  await page
    .getByLabel("QR image")
    .setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: sample });
  await expect(page.getByLabel("UPI ID")).toHaveValue("demo@bank");
  await expect(page.getByLabel("Display name")).toHaveValue("River Cafe");
  await moreOptions(page);
  await page.getByLabel("Use limit").selectOption("1");
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG" }).click();
  const path = await (await download).path();
  const { data, info } = await sharp(path)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const link = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  expect(link).toMatch(/^https?:\/\/[^/]+\/pay#[\w-]{22}\.[\w-]{22}$/);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(link);
  const payer = await browser.newPage();
  const sent: string[] = [];
  payer.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));
  await payer.goto(link!);
  await expect(
    payer.getByRole("heading", { name: "River Cafe" }),
  ).toBeVisible();
  await expect(payer.locator("body")).not.toContainText("demo@bank");
  await payer.reload();
  await payer.getByRole("button", { name: "Continue to UPI app" }).click();
  const uri = await payer
    .getByRole("link", { name: "Open UPI app" })
    .getAttribute("href");
  expect(new URL(uri!).searchParams.get("pa")).toBe("demo@bank");
  expect(new URL(uri!).searchParams.get("am")).toBe("12.50");
  const key = link!.split(".").at(-1)!;
  expect(sent.length).toBeGreaterThan(3);
  expect(sent.filter((r) => r.includes(key) || r.includes("demo@"))).toEqual(
    [],
  );
  // The payer's own tab can still finish. Anyone else finds the pass spent.
  await payer.reload();
  await expect(payer.getByRole("button", { name: "I’ve paid" })).toBeVisible();
  await expect(payer.locator("body")).not.toContainText("demo@bank");
  const other = await browser.newPage();
  await other.goto(link!);
  await expect(other.getByText(/reached its use limit/)).toBeVisible();
  await other.close();
  await page.reload();
  await page.getByRole("button", { name: /Recent passes/ }).click();
  await page.getByRole("button", { name: /River Cafe/ }).click();
  await expect(page.getByText(/reached its use limit/)).toBeVisible();
  await page.getByLabel("UPI ID").fill("test@bank");
  await page.getByLabel("Display name").fill("New request");
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  const token = () =>
    page.evaluate(() => {
      const pass = JSON.parse(localStorage.getItem("maskpay_passes_v4")!)[0];
      return pass.id + "." + pass.key;
    });
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  const first = await token();
  await page.getByRole("button", { name: "Replace" }).click();
  await page.getByRole("button", { name: "Yes, replace it" }).click();
  await expect.poll(token).not.toBe(first);
  const second = await token();
  await payer.goto(new URL("/pay#" + first, link).href);
  await expect(payer.getByText("no longer available")).toBeVisible();
  await payer.goto(new URL("/pay#" + second, link).href);
  await expect(
    payer.getByRole("heading", { name: "New request" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch off", exact: true }).click();
  await page.getByRole("button", { name: "Yes, switch it off" }).click();
  await expect(page.getByText(/Switched off\. The old/)).toBeVisible();
  await expect(page.locator(".off-note")).toContainText("switched off");
  await expect(page.locator(".real-qr")).toHaveCount(0);
  await payer.getByRole("button", { name: "Continue to UPI app" }).click();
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
    .locator(".stop")
    .first()
    .getByRole("link", { name: "Make my QR" })
    .click();
  await page.getByLabel("UPI ID").fill("person@bank");
  await page.getByLabel("Display name").fill("Riverside");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.reload();
  await saved(page, "Profiles");
  await page.getByRole("button", { name: /^Riverside/ }).click();
  await page.getByRole("button", { name: "Split bill" }).click();
  await page.getByLabel("Bill total").fill("100");
  await page.getByLabel("People").fill("3");
  await page.getByText("Apply split").click();
  await expect(page.getByLabel("Amount (₹)")).toHaveValue("33.34");
  await expect(page.getByLabel("Use limit")).toHaveValue("3");
  await page.getByRole("button", { name: "Direct UPI" }).click();
  await page.getByRole("button", { name: "Create direct QR" }).click();
  await expect(page.getByText("Copy UPI link")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
test("a code guards the UPI ID, wrong tries lock the pass", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  await page.getByLabel("UPI ID").fill("9876543210@bank");
  await expect(page.getByText(/is your phone number/)).toBeVisible();
  await page.getByLabel("Display name").fill("River Cafe");
  await moreOptions(page);
  await page.getByLabel(/Ask for a 4-digit code/).check();
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  const pin = (await page.getByTestId("pin").textContent())!;
  const hash = await page.evaluate(() => {
    const pass = JSON.parse(localStorage.getItem("maskpay_passes_v4")!)[0];
    return "#" + pass.id + "." + pass.key;
  });
  const payer = await context.newPage();
  await payer.goto("/pay" + hash);
  const code = payer.getByLabel("4-digit code from the sender");
  const go = payer.getByRole("button", { name: "Continue to UPI app" });
  const wrong = pin === "0000" ? "1111" : "0000";
  await code.fill(wrong);
  await go.click();
  await expect(payer.getByText("Wrong code. 4 tries left.")).toBeVisible();
  await code.fill(pin);
  await go.click();
  await expect(
    payer.getByRole("link", { name: "Open UPI app" }),
  ).toHaveAttribute("href", /9876543210%40bank/);
  // A new tab is a new visit.
  await payer.evaluate(() => sessionStorage.clear());
  await payer.reload();
  for (const left of ["3 tries", "2 tries", "1 try"]) {
    await code.fill(wrong);
    await go.click();
    await expect(payer.getByText(`Wrong code. ${left} left.`)).toBeVisible();
  }
  await code.fill(wrong);
  await go.click();
  await expect(payer.getByText(/Too many wrong codes/)).toBeVisible();
});
test("a lost reply can be retried without spending a second use", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  await page.getByLabel("UPI ID").fill("demo@bank");
  await page.getByLabel("Display name").fill("River Cafe");
  await moreOptions(page);
  await page.getByLabel("Use limit").selectOption("1");
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  await expect(page.locator(".real-qr")).toBeVisible();
  const hash = await page.evaluate(() => {
    const pass = JSON.parse(localStorage.getItem("maskpay_passes_v4")!)[0];
    return "#" + pass.id + "." + pass.key;
  });
  const payer = await context.newPage();
  await payer.goto("/pay" + hash);
  // The server handles the first request, but its reply never arrives.
  await payer.route(
    "**/api/pass/use",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  const go = payer.getByRole("button", { name: "Continue to UPI app" });
  await go.click();
  await expect(payer.locator(".problem")).toBeVisible();
  await go.click();
  await expect(payer.getByRole("link", { name: "Open UPI app" })).toBeVisible();
});
test("an uploaded QR shows what it exposed, and erase switches passes off first", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  const image = await QRCode.toBuffer(
    "upi://pay?pa=demo@bank&pn=River%20Cafe&mc=5411",
    { width: 420 },
  );
  await page
    .getByLabel("QR image")
    .setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: image });
  await expect(page.locator(".exposed")).toContainText("Merchant code");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  await expect(page.locator(".real-qr")).toBeVisible();
  const hash = await page.evaluate(() => {
    const pass = JSON.parse(localStorage.getItem("maskpay_passes_v4")!)[0];
    return "#" + pass.id + "." + pass.key;
  });
  await saved(page, "Erase my data");
  await page.getByRole("button", { name: "Switch off and erase" }).click();
  await expect(page.getByText(/saved data erased/)).toBeVisible();
  const kept = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k !== "maskpay_motion"),
  );
  expect(kept).toEqual([]);
  const payer = await context.newPage();
  await payer.goto("/pay" + hash);
  await expect(payer.getByText("The creator revoked this pass.")).toBeVisible();
});
test("unsupported QR images are explained and dialogs close with Escape", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const invalid = await QRCode.toBuffer("https://example.com/", { width: 420 });
  await page
    .getByLabel("QR image")
    .setInputFiles({ name: "web.png", mimeType: "image/png", buffer: invalid });
  await expect(page.getByText(/Use a UPI payment QR/)).toBeVisible();
  await saved(page, "Profiles");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("what one QR exposed is not shown against another person's ID", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.getByLabel("UPI ID").fill("9876543210@bank");
  await page.getByLabel("Display name").fill("Asha");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page
    .getByLabel("UPI ID")
    .fill("upi://pay?pa=shop@bank&pn=Shop&mc=5411");
  await expect(page.locator(".exposed")).toContainText("Merchant code");
  await saved(page, "Profiles");
  await page.getByRole("button", { name: /^Asha/ }).click();
  await expect(page.locator(".exposed")).toHaveCount(0);
  await expect(page.getByText(/is your phone number/)).toBeVisible();
});
test("a bill total can be typed with commas", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Split bill" }).click();
  await page.getByLabel("Bill total").fill("1,201");
  await expect(page.locator(".split-summary")).toContainText("₹600.50 each");
});
test("a slow answer for one link never opens payment for another", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  const hashes: string[] = [];
  for (const name of ["First", "Second"]) {
    await page.getByLabel("UPI ID").fill(name.toLowerCase() + "@bank");
    await page.getByLabel("Display name").fill(name);
    await page.getByRole("button", { name: "Create hidden QR" }).click();
    await expect(page.locator(".real-qr")).toBeVisible();
    hashes.push(
      await page.evaluate(() => {
        const pass = JSON.parse(localStorage.getItem("maskpay_passes_v4")!)[0];
        return "#" + pass.id + "." + pass.key;
      }),
    );
  }
  const payer = await context.newPage();
  await payer.goto("/pay" + hashes[0]);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await payer.route("**/api/pass/use", async (route) => {
    await held;
    await route.continue();
  });
  const go = payer.getByRole("button", { name: /Continue to UPI app|Opening/ });
  await go.click();
  await payer.evaluate((hash) => (location.hash = hash), hashes[1]);
  await expect(payer.getByRole("heading", { name: "Second" })).toBeVisible();
  const reply = payer.waitForResponse("**/api/pass/use");
  release();
  await (await reply).finished();
  await payer.waitForTimeout(500);
  await expect(payer.getByRole("link", { name: "Open UPI app" })).toHaveCount(
    0,
  );
  await expect(go).toBeEnabled();
});
test("a dropped connection is explained, and a cut-off reply is not a pass", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.getByLabel("UPI ID").fill("demo@bank");
  await page.getByLabel("Display name").fill("River Cafe");
  const make = page.getByRole("button", { name: "Create hidden QR" });
  const alert = page.locator(".error");
  await page.route("**/api/pass/create", (route) => route.abort());
  await make.click();
  await expect(alert).toHaveText(/Couldn’t reach MaskPay/);
  await page.unroute("**/api/pass/create");
  await page.route("**/api/pass/create", (route) =>
    route.fulfill({ contentType: "application/json", body: '{"ownerKey":"a' }),
  );
  await make.click();
  await expect(alert).toBeVisible();
  await expect(page.locator(".real-qr")).toHaveCount(0);
});
test("a new code is uncovered by tiles, or at once with motion off", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const create = async () => {
    await page.getByLabel("UPI ID").fill("demo@bank");
    await page.getByLabel("Display name").fill("River Cafe");
    await page.getByRole("button", { name: "Create hidden QR" }).click();
    await expect(page.locator(".real-qr")).toBeVisible();
  };
  const cover = page.locator(".uncover rect").last();
  const gone = "matrix(1, 0, 0, 0, 0, 0)";
  await create();
  await expect(cover).toHaveCSS("transform", gone);

  const motion = page.getByRole("button", { name: "Motion on" });
  await motion.click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Motion off" })).toBeVisible();
  await create();
  await expect(cover).toHaveCSS("animation-name", "none");
  await expect(cover).toHaveCSS("transform", gone);
});
test("on a phone the QR comes into view, and so does the reason when it fails", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/dashboard");
  await expect(page.locator("#output")).toBeHidden();
  await moreOptions(page);
  await page.getByText("Saved", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Erase my data" }),
  ).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.getByRole("heading", { level: 1 }).click();
  await expect(
    page.getByRole("button", { name: "Erase my data" }),
  ).toBeHidden();
  await page.getByLabel("UPI ID").fill("demo@bank");
  await page.getByLabel("Display name").fill("River Cafe");
  await page.route("**/api/pass/create", (route) =>
    route.fulfill({ status: 503, json: { error: "Storage is busy." } }),
  );
  const create = page.getByRole("button", { name: "Create hidden QR" });
  await create.click();
  await expect(page.locator(".workspace .error")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#output")).toBeHidden();
  await page.unroute("**/api/pass/create");
  await create.click();
  await expect(page.locator(".real-qr")).toBeInViewport({ ratio: 1 });
});
test("folded options still say what is set, and the menu closes by keyboard", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const options = page.locator(".options summary");
  await expect(options).toContainText("15 minutes · Unlimited uses");
  await moreOptions(page);
  await page.getByLabel("Expires in").selectOption("60");
  await page.getByLabel("Use limit").selectOption("1");
  await page.getByLabel(/Ask for a 4-digit code/).check();
  await options.click();
  await expect(options).toContainText("1 hour · 1 use · 4-digit code");
  await page.getByRole("button", { name: "Direct UPI" }).click();
  await expect(options).toContainText("Add a note");
  const menu = page.getByText("Saved", { exact: true });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Templates" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Templates" })).toBeHidden();
  await expect(menu).toBeFocused();
});
