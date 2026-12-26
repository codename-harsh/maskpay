import { test, expect, type Page } from "@playwright/test";

async function fill(page: Page) {
  await page.goto("/dashboard");
  await page.getByLabel("UPI ID").fill("sample@upi");
  await page.getByLabel("Display name").fill("River Cafe");
  await page.getByLabel("Amount (₹)").fill("60");
  await page.getByLabel("Note", { exact: true }).fill("Lunch");
  await page.getByLabel("Use limit").selectOption("2");
  await page.getByLabel("Expires in").selectOption("5");
}
test("save, repeat with a fresh pass, edit and delete a local template", async ({
  page,
}) => {
  await fill(page);
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await page.getByLabel("Template name").fill("Canteen");
  await page.getByRole("button", { name: "Save current draft" }).click();
  const quick = page.locator(".repeat-strip button");
  await expect(quick).toContainText("Canteen");
  await page.reload();
  const generated = () =>
    page
      .waitForResponse("**/api/pass/create")
      .then((r) => r.request().postDataJSON());
  const first = generated();
  await quick.click();
  const one = await first;
  await expect(page.getByRole("timer")).toHaveText(/0[45]:\d\d/);
  await expect(page.getByTestId("uses")).toHaveText("0 / 2");
  await expect(page.locator(".id")).not.toContainText("sample");
  const second = generated();
  await quick.click();
  const two = await second;
  expect(two.id).not.toBe(one.id);
  expect(two.vpa).not.toBe(one.vpa);
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("maskpay_templates_v1")!),
  );
  expect(stored).toEqual([
    {
      name: "Canteen",
      direct: false,
      settings: {
        amount: "60",
        alias: "River Cafe",
        vpa: "sample@upi",
        note: "Lunch",
        minutes: 5,
        limit: 2,
        pin: false,
      },
    },
  ]);
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "Load draft" }).click();
  await expect(page.locator(".real-qr")).toHaveCount(0);
  await page.getByLabel("Amount (₹)").fill("70");
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await expect(page.getByLabel("Template name")).toHaveValue("Canteen");
  await page.getByRole("button", { name: "Update template" }).click();
  await expect(quick).toContainText("₹70");
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "Delete template Canteen" }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await page.reload();
  await expect(quick).toHaveCount(0);
});
test("uses and countdown update in place and a spent link stops being shareable", async ({
  page,
  request,
}) => {
  await fill(page);
  const result = page.waitForRequest("**/api/pass/create");
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  const { id, proof } = (await result).postDataJSON();
  const send = (action: string, receipt = "") =>
    request.post("/api/pass/" + action, { data: { id, proof, receipt } });
  const usage = page.getByTestId("uses");
  await expect(page.locator(".pass-status")).toHaveText("Live");
  const time = await page.getByRole("timer").textContent();
  expect((await send("preview")).ok()).toBe(true);
  await expect(page.getByRole("timer")).not.toHaveText(time!);
  await expect(usage).toHaveText("0 / 2");
  expect((await send("use", "a".repeat(22))).ok()).toBe(true);
  await expect(usage).toHaveText("1 / 2", { timeout: 15000 });
  await page.getByRole("button", { name: /Recent passes/ }).click();
  await expect(page.locator(".recent-stats")).toContainText("1 / 2 uses");
  await page.keyboard.press("Escape");
  expect((await send("use", "b".repeat(22))).ok()).toBe(true);
  await expect(usage).toHaveText("2 / 2", { timeout: 15000 });
  await expect(page.locator(".pass-status")).toHaveText("Limit reached");
  await expect(page.getByRole("button", { name: "Copy link" })).toHaveCount(0);
});
test("server time corrects the countdown and expired passes disappear from the scanner", async ({
  page,
}) => {
  await page.route("**/api/pass/events", (route) =>
    route.fulfill({
      json: { uses: 0, limit: 2, serverTime: 1000, expires: 3500 },
    }),
  );
  await fill(page);
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  await expect(page.locator(".pass-status")).toHaveText("Live");
  await expect(page.locator(".pass-status")).toHaveText("Expired", {
    timeout: 6500,
  });
  await expect(page.locator(".real-qr")).toHaveCount(0);
});
test("mobile direct templates stay local and do not start tracking", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/")) calls.push(r.url());
  });
  await fill(page);
  await page.getByRole("button", { name: "Direct UPI", exact: true }).click();
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await page.getByRole("button", { name: "Save current draft" }).click();
  await page.reload();
  const quick = page.locator(".repeat-strip button");
  await expect(quick).toContainText("Direct");
  await quick.click();
  await expect(
    page.getByRole("button", { name: "Copy UPI link" }),
  ).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(0);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  expect(calls).toEqual([]);
});
test("loading a template without a code clears the code from the last draft", async ({
  page,
}) => {
  await fill(page);
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await page.getByRole("button", { name: "Save current draft" }).click();
  // Older templates have no code setting at all.
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem("maskpay_templates_v1")!);
    delete list[0].settings.pin;
    localStorage.setItem("maskpay_templates_v1", JSON.stringify(list));
  });
  await page.reload();
  const code = page.getByLabel(/Ask for a 4-digit code/);
  await code.check();
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "Load draft" }).click();
  await expect(code).not.toBeChecked();
});
test("a stalled status request does not leave the studio blind", async ({
  page,
}) => {
  // Browsers keep these two modes on separate connections, so the retry must
  // change mode to get off a dead one.
  const modes: (string | undefined)[] = [];
  await page.exposeFunction("sawMode", (mode?: string) => modes.push(mode));
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (url, init) => {
      if (String(url).endsWith("/events"))
        (window as unknown as { sawMode: (m?: string) => void }).sawMode(
          init?.credentials,
        );
      return real(url, init);
    };
  });
  const sent: number[] = [];
  await page.route("**/api/pass/events", async (route) => {
    sent.push(Date.now());
    // The second check never gets a reply.
    if (sent.length !== 2) await route.continue();
  });
  await fill(page);
  await page.getByRole("button", { name: "Create hidden QR" }).click();
  await expect(page.locator(".pass-status")).toHaveText("Live");
  await expect.poll(() => sent.length, { timeout: 40000 }).toBe(3);
  expect(sent[2] - sent[1]).toBeLessThan(8000);
  expect(modes.slice(0, 3)).toEqual(["same-origin", "same-origin", "omit"]);
  await expect(page.locator(".pass-status")).toHaveText("Live");
});
