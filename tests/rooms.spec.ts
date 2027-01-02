import { test, expect, type Browser, type Page } from "@playwright/test";
import { saved } from "./studio";

const utr = "412345678901";
async function make(page: Page, names = "Aman\nRiya, Zoya") {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Split rooms/ }).click();
  await page.getByLabel("Your UPI ID").fill("demo@bank");
  await page.getByLabel("Your display name").fill("Harsh");
  await page.getByLabel("What is it for?").fill("Dinner");
  await page.getByLabel("Each person pays (₹)").fill("600");
  await page.getByLabel("Friends who owe you").fill(names);
  await page.getByRole("button", { name: "Create split room" }).click();
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  return page.evaluate(() => {
    const room = JSON.parse(localStorage.getItem("maskpay_rooms_v1")!)[0];
    return "/room#" + room.id + "." + room.key;
  });
}
async function friend(browser: Browser, link: string) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 760 },
  });
  const phone = await context.newPage();
  await phone.goto(link);
  await expect(
    phone.getByRole("heading", { name: "Which one is you?" }),
  ).toBeVisible();
  return phone;
}
const seat = (page: Page, name: string) =>
  page.getByRole("listitem", { name, exact: true });
const slow = { timeout: 20000 };

test("a friend picks a name, pays and is confirmed by the creator", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const phone = await friend(browser, link);
  const sent: string[] = [];
  phone.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));
  await expect(phone.locator("body")).not.toContainText("demo@bank");
  await phone.getByRole("button", { name: "Riya" }).click();
  const app = phone.getByRole("link", { name: "Open UPI app" });
  await expect(app).toHaveAttribute("href", /pa=demo%40bank.*am=600\.00/);

  // The name belongs to this phone, also after a reload.
  await phone.reload();
  await expect(phone.locator(".me")).toContainText("Riya");
  await expect(app).toBeVisible();
  const other = await friend(browser, link);
  await expect(other.getByRole("button", { name: /Riya/ })).toBeDisabled();

  await phone.getByRole("button", { name: "I’ve paid" }).click();
  await phone.getByLabel("12-digit UTR").fill(utr);
  await phone.getByRole("button", { name: "Tell them I paid" }).click();
  await expect(phone.locator(".paid-state")).toContainText("Sent.");
  expect(await phone.evaluate(() => document.body.scrollWidth)).toBe(360);
  const key = link.split(".")[1];
  for (const hidden of [utr, "demo@bank", "Riya", key])
    expect(sent.filter((r) => r.includes(hidden))).toEqual([]);

  const riya = seat(page, "Riya");
  await expect(riya).toContainText(utr, slow);
  await expect(riya).toContainText("Not checked yet");
  await riya.getByRole("button", { name: "Not found" }).click();
  await expect(phone.locator(".paid-state")).toContainText(
    "could not find",
    slow,
  );
  await phone.getByRole("button", { name: "Tell them I paid" }).click();
  await expect(riya).toContainText("Not checked yet", slow);
  await riya.getByRole("button", { name: "Money received" }).click();
  await expect(page.locator(".room-board")).toContainText(
    "You confirmed ₹600 of ₹1,800 · 1 of 3",
  );
  await expect(phone.locator(".paid-state")).toHaveText(
    "They confirmed your payment.",
    slow,
  );
  await expect(other.locator("body")).not.toContainText(/confirmed/);
  for (const p of [page, phone])
    await expect(p.locator("body")).not.toContainText(/verified/i);
  await phone.context().close();
  await other.context().close();
});

test("the creator frees a name that the wrong person took", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const wrong = await friend(browser, link);
  await wrong.getByRole("button", { name: "Aman" }).click();
  await expect(wrong.locator(".me")).toContainText("Aman");
  const aman = seat(page, "Aman");
  await aman.getByRole("button", { name: "Free name" }).click(slow);
  await aman.getByRole("button", { name: "Yes, free it" }).click();
  await expect(aman).toContainText("Has not opened a name");
  await expect(wrong.locator(".problem")).toContainText(
    "freed your name",
    slow,
  );
  // A slip of the finger can also be undone without the creator.
  await wrong.getByRole("button", { name: "Zoya" }).click();
  await wrong.getByRole("button", { name: "Not me" }).click();
  await expect(wrong.getByRole("button", { name: "Zoya" })).toBeEnabled();
  await wrong.context().close();
});

test("two phones picking the same name: the second one is told", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const [a, b] = [await friend(browser, link), await friend(browser, link)];
  // Keep b's list out of date, as if both tapped together.
  await b.route("**/api/room/view", (route) => route.abort());
  await a.getByRole("button", { name: "Aman" }).click();
  await expect(a.locator(".me")).toContainText("Aman");
  await b.getByRole("button", { name: "Aman" }).click();
  await expect(b.locator("section [role=alert]")).toContainText(
    "already took this name",
  );
  await a.context().close();
  await b.context().close();
});

test("two tabs on one phone share one name", async ({ page, browser }) => {
  const link = await make(page);
  const phone = await friend(browser, link);
  const tab = await phone.context().newPage();
  // This tab does not hear about the choice made in the other one.
  await tab.goto(link);
  await expect(tab.getByRole("button", { name: "Zoya" })).toBeEnabled();
  await tab.route("**/api/room/view", (route) => route.abort());
  await phone.getByRole("button", { name: "Aman" }).click();
  await expect(phone.locator(".me")).toContainText("Aman");
  await tab.getByRole("button", { name: "Zoya" }).click();
  await expect(tab.locator("section [role=alert]")).toContainText(
    "already has another name",
  );
  await tab.unroute("**/api/room/view");
  // After failures the page waits longer each time. Back online, it asks at once.
  await tab.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(tab.locator(".me")).toContainText("Aman", slow);
  await phone.context().close();
});

test("a room with unreadable details is refused, not retried", async ({
  page,
  browser,
}) => {
  const link = await make(page);
  const phone = await friend(browser, link);
  await phone.route("**/api/room/view", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ json: { ...body, card: "A".repeat(80) } });
  });
  await phone.reload();
  await expect(phone.locator("section [role=alert]")).toContainText(
    "Do not pay",
  );
  await phone.context().close();
});

test("different amounts, cash and a reminder for the rest", async ({
  page,
  browser,
  context,
  baseURL,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(baseURL!).origin,
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Split bill" }).click();
  await page.getByLabel("Bill total (₹)").fill("1,200");
  await page.getByLabel("People").fill("3");
  await page.getByRole("button", { name: /split room/ }).click();
  await expect(page.getByLabel("Each person pays (₹)")).toHaveValue("400.00");
  await page.getByLabel("Your UPI ID").fill("demo@bank");
  await page.getByLabel("Your display name").fill("Harsh");
  await page.getByLabel("Friends who owe you").fill("Aman\nconstructor");
  await page.getByLabel("Different amounts").check();
  await page.getByLabel("Amount for Aman").fill("0");
  await page.getByRole("button", { name: "Create split room" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "above zero",
  );
  await page.getByLabel("Amount for Aman").fill("250.50");
  await expect(page.locator(".split-summary")).toContainText("₹650.50");
  await page.getByRole("button", { name: "Create split room" }).click();

  const aman = seat(page, "Aman");
  await aman.getByRole("button", { name: "Paid another way" }).click();
  await expect(page.locator(".room-board")).toContainText(
    "You confirmed ₹250.50 of ₹650.50 · 1 of 2",
  );
  await page.getByRole("button", { name: "Copy reminder" }).click();
  await expect(page.locator(".room-notice")).toContainText("Reminder copied");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("constructor (₹400)");
  expect(text).not.toContain("Aman");
  const phone = await friend(browser, text.slice(text.indexOf("/room#")));
  await expect(phone.getByRole("button", { name: /Aman/ })).toBeDisabled();
  await phone.getByRole("button", { name: /constructor/ }).click();
  await expect(
    phone.getByRole("link", { name: "Open UPI app" }),
  ).toHaveAttribute("href", /am=400\.00/);
  await phone.context().close();
  await aman.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".room-board")).toContainText("₹0 of ₹650.50");
});

test("closing a room, or erasing everything, stops the link", async ({
  page,
  browser,
}) => {
  const first = await make(page);
  const phone = await friend(browser, first);
  await page.getByRole("button", { name: "Close room" }).click();
  await page.getByRole("button", { name: "Yes, close it" }).click();
  await expect(page.getByRole("dialog")).toContainText("Room closed");
  await expect(phone.locator("section [role=alert]")).toContainText(
    "closed",
    slow,
  );

  const second = await make(page);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Split rooms (1)" }),
  ).toBeVisible();
  await saved(page, "Erase my data");
  await expect(page.getByRole("dialog")).toContainText("1 split room");
  await page.getByRole("button", { name: "Switch off and erase" }).click();
  await expect(page.locator(".notice").first()).toContainText("erased");
  expect(
    await page.evaluate(() => localStorage.getItem("maskpay_rooms_v1")),
  ).toBeNull();
  await phone.goto(second);
  await phone.reload();
  await expect(phone.locator("section [role=alert]")).toContainText("closed");
  await phone.context().close();
});

test("the room page is private and works in Hindi", async ({
  page,
  browser,
  request,
}) => {
  const reply = await request.get("/room");
  expect(reply.headers()["x-robots-tag"]).toContain("noindex");
  expect(reply.headers()["cache-control"]).toContain("no-store");
  expect((await request.get("/pay")).headers()["x-robots-tag"]).toContain(
    "noindex",
  );
  const link = await make(page, "अमन\nरिया");
  const context = await browser.newContext({
    locale: "hi-IN",
    viewport: { width: 360, height: 740 },
  });
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByRole("button", { name: "अमन" }).click();
  await expect(phone.getByRole("link", { name: "UPI ऐप खोलें" })).toBeVisible();
  expect(await phone.evaluate(() => document.body.scrollWidth)).toBe(360);
  await phone.goto("/room#broken");
  await phone.reload();
  await expect(phone.locator("section [role=alert]")).toBeVisible();
  await context.close();
});
