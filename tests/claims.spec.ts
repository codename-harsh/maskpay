import { test, expect, type Page } from "@playwright/test";
import { moreOptions } from "./studio";

const utr = "412345678901";
async function make(page: Page, limit = "1") {
  await page.goto("/dashboard");
  await page.getByLabel("UPI ID").fill("demo@bank");
  await page.getByLabel("Display name").fill("River Cafe");
  await page.getByLabel("Amount (₹)").fill("60");
  await moreOptions(page);
  await page.getByLabel("Use limit").selectOption(limit);
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  await expect(page.locator(".real-qr")).toBeVisible();
  return page.evaluate(() => {
    const pass = JSON.parse(localStorage.getItem("maskpay_passes_v4")!)[0];
    return "/pay#" + pass.id + "." + pass.key;
  });
}
async function pay(payer: Page, link: string) {
  await payer.goto(link);
  await payer.getByRole("button", { name: "Continue to UPI app" }).click();
  await expect(payer.getByRole("link", { name: "Open UPI app" })).toBeVisible();
}
async function claim(payer: Page, value: string) {
  await payer.getByRole("button", { name: "I’ve paid" }).click();
  await payer.getByLabel("12-digit UTR").fill(value);
  await payer.getByRole("button", { name: "Send to the receiver" }).click();
}

test("a payer sends a UTR after the UPI app reloads the tab, and the receiver confirms it", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const context = await browser.newContext({
    viewport: { width: 360, height: 760 },
  });
  const payer = await context.newPage();
  const sent: string[] = [];
  payer.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));
  await pay(payer, link);
  await payer.reload();
  await payer.getByRole("button", { name: "I’ve paid" }).click();
  const field = payer.getByLabel("12-digit UTR");
  await field.fill("4123");
  await payer.getByRole("button", { name: "Send to the receiver" }).click();
  expect(sent.some((r) => r.includes("/claim"))).toBe(false);
  await field.fill("4123 4567 8901");
  await expect(field).toHaveValue(utr);
  await payer.getByRole("button", { name: "Send to the receiver" }).click();
  await expect(payer.locator(".paid-state")).toContainText("Sent.");
  expect(sent.some((r) => r.includes("/claim"))).toBe(true);
  expect(sent.filter((r) => r.includes(utr))).toEqual([]);
  expect(await payer.evaluate(() => document.body.scrollWidth)).toBe(360);

  // The single use is spent, yet the studio must still hear about the claim.
  const claims = page.getByRole("region", { name: "Payment claims" });
  await expect(claims).toContainText(utr, { timeout: 15000 });
  await expect(page.locator(".pass-status")).toHaveText("Limit reached");
  await page.getByRole("button", { name: /Recent passes/ }).click();
  await expect(page.locator(".to-check")).toHaveText(
    "1 payment claim to check",
  );
  await page.keyboard.press("Escape");
  await claims.getByRole("button", { name: "Not found" }).click();
  await expect(payer.locator(".paid-state")).toContainText("could not find", {
    timeout: 15000,
  });
  await payer.getByRole("button", { name: "Send to the receiver" }).click();
  await expect(claims).toContainText("Not checked yet", { timeout: 15000 });
  await claims.getByRole("button", { name: "Money received" }).click();
  await expect(claims).toContainText("You confirmed this");
  await expect(payer.locator(".paid-state")).toHaveText(
    "The receiver confirmed your payment.",
    { timeout: 15000 },
  );
  await expect(payer.locator("body")).not.toContainText(/verified/i);
  await context.close();
});

test("the studio flags a UTR that was already used on another pass", async ({
  page,
  browser,
}) => {
  const claims = page.getByRole("region", { name: "Payment claims" });
  for (const again of [false, true]) {
    const payer = await browser.newPage();
    await pay(payer, await make(page));
    await claim(payer, utr);
    await expect(claims).toContainText(utr, { timeout: 15000 });
    await expect(claims.getByText(/sent more than once/)).toHaveCount(
      again ? 1 : 0,
    );
    if (!again) {
      await claims.getByRole("button", { name: "Money received" }).click();
      await expect(claims).toContainText("You confirmed this");
    }
    await payer.close();
  }
});

test("a stalled status check is retried as soon as it times out", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const payer = await browser.newPage();
  await pay(payer, link);
  let stalled = 0;
  let sent = false;
  await payer.route("**/api/pass/status", async (route) => {
    // The first check after sending never gets a reply.
    if (sent && !stalled++) return;
    await route.continue();
  });
  sent = true;
  await claim(payer, utr);
  await expect(payer.locator(".paid-state")).toContainText("Sent.");
  await expect.poll(() => stalled).toBe(1);

  const claims = page.getByRole("region", { name: "Payment claims" });
  await expect(claims).toContainText(utr, { timeout: 15000 });
  await claims.getByRole("button", { name: "Money received" }).click();
  await expect(claims).toContainText("You confirmed this");
  // The first timeout is 5 seconds, and the retry follows at once.
  await expect(payer.locator(".paid-state")).toHaveText(
    "The receiver confirmed your payment.",
    { timeout: 12000 },
  );
  await payer.close();
});

test("a receiver who corrects a wrong tap reaches the payer", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const payer = await browser.newPage();
  await pay(payer, link);
  await claim(payer, utr);
  const claims = page.getByRole("region", { name: "Payment claims" });
  await expect(claims).toContainText(utr, { timeout: 15000 });
  await claims.getByRole("button", { name: "Not found" }).click();
  const state = payer.locator(".paid-state");
  await expect(state).toContainText("could not find", { timeout: 15000 });
  await claims.getByRole("button", { name: "Money received" }).click();
  await expect(state).toHaveText("The receiver confirmed your payment.", {
    timeout: 15000,
  });
  await payer.close();
});

test("switching tabs does not add more status checks", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const payer = await browser.newPage();
  await pay(payer, link);
  await claim(payer, utr);
  await expect(payer.locator(".paid-state")).toContainText("Sent.");
  let checks = 0;
  await payer.route("**/api/pass/status", async (route) => {
    checks++;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  // Coming back to the tab several times while one check is still running.
  await payer.evaluate(() => {
    for (let i = 0; i < 5; i++)
      document.dispatchEvent(new Event("visibilitychange"));
  });
  await payer.waitForTimeout(3000);
  // None is fine too: the check already running covers every return.
  expect(checks).toBeLessThanOrEqual(1);
  await payer.close();
});
