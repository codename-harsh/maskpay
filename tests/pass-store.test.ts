import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

// Fakes the network, so the store's own requests are covered. The save script is
// imitated, not run. Only a deployment with real Redis proves the script itself.
process.env.UPSTASH_REDIS_REST_URL = "https://store.invalid";
process.env.UPSTASH_REDIS_REST_TOKEN = "fake";
process.env.ENCRYPTION_MASTER_KEY = "a fake key used only by this test file";
process.env.VERCEL_ENV = "preview";

const DAY = 86400000;
const text = (size: number) =>
  randomBytes(size).toString("base64url").slice(0, size);
const records = new Map<string, string>();
let expiries: number[] = [];
let delay = 0;
/** Replies to give, or errors to throw, before the store works again. */
let faults: (Response | Error)[] = [];

globalThis.fetch = async (input, init) => {
  assert.equal(String(input), "https://store.invalid");
  const [name, ...args] = JSON.parse(String(init?.body)) as string[];
  if (delay) await new Promise((r) => setTimeout(r, Math.random() * delay));
  const fault = faults.shift();
  if (fault instanceof Error) throw fault;
  if (fault) return fault;
  if (name === "GET")
    return Response.json({ result: records.get(args[0]) ?? null });
  assert.equal(name, "EVAL");
  const [, keys, key, expected, value, expires] = args;
  assert.equal(keys, "1");
  if ((records.get(key)?.split(":")[0] ?? "") !== expected)
    return Response.json({ result: 0 });
  records.set(key, value);
  expiries.push(Number(expires));
  return Response.json({ result: 1 });
};
beforeEach(() => {
  records.clear();
  expiries = [];
  faults = [];
  delay = 0;
});
async function makePass(limit = 0, size = 40) {
  const { create } = await import("../src/lib/passes");
  const link = { id: text(22), proof: text(43) };
  const fields = { card: text(size), vpa: text(60), minutes: 1440, limit };
  const { ownerKey } = await create({ ...link, ...fields });
  return { link, ownerKey, fields };
}

test("a pass can be used and revoked, whatever its size", async () => {
  const { access } = await import("../src/lib/passes");
  for (const size of [40, 1400]) {
    const { link, ownerKey } = await makePass(0, size);
    await access("use", { ...link, receipt: text(22) });
    assert.deepEqual(await access("revoke", { ...link, ownerKey }), {
      revoked: true,
    });
  }
});
test("records are kept apart by deployment and hold nothing readable", async () => {
  const { link, fields } = await makePass();
  const [[key, value]] = [...records];
  assert.equal(key, "preview/passes/" + link.id);
  assert.ok(!value.includes(fields.card) && !value.includes(link.proof));
});
test("a pass outlives its claim window and then deletes itself", async () => {
  await makePass();
  const kept = expiries[0] - Date.now();
  assert.ok(kept > DAY + 30 * 60000 && kept <= 3 * DAY);
});
test("an id that is taken is never overwritten", async () => {
  const { create } = await import("../src/lib/passes");
  const { link, fields } = await makePass();
  const before = [...records.values()];
  await assert.rejects(create({ ...link, ...fields }), { status: 409 });
  assert.deepEqual([...records.values()], before);
});
test("two payers racing for the last use: one gets it", async () => {
  const { access } = await import("../src/lib/passes");
  const { link } = await makePass(1);
  delay = 10;
  const results = await Promise.allSettled(
    [1, 2].map(() => access("use", { ...link, receipt: text(22) })),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
});
test("one dropped read is repeated, a failing store is an error", async () => {
  const { access } = await import("../src/lib/passes");
  const { link } = await makePass();
  faults = [new TypeError("fetch failed")];
  assert.ok(await access("preview", link));
  // Must not look like a missing pass, or a payer is told it is gone.
  const full = () =>
    Response.json(
      { error: "ERR max requests limit exceeded" },
      { status: 400 },
    );
  faults = [full(), full()];
  await assert.rejects(access("preview", link), {
    name: "StoreError",
    message: "400 ERR max requests limit exceeded",
  });
});
test("20 friends at once on a slow store: nobody is lost or refused", async () => {
  const { access, create } = await import("../src/lib/rooms");
  const link = { id: text(22), proof: text(43) };
  const { ownerKey } = await create({
    ...link,
    card: text(3000),
    vpa: text(60),
    seats: 20,
    days: 7,
  });
  delay = 20;
  await Promise.all(
    Array.from({ length: 20 }, async (_, seat) => {
      const key = text(22);
      await access("take", { ...link, seat, key });
      await access("paid", { ...link, key, box: "" });
    }),
  );
  delay = 0;
  const { seats } = (await access("manage", { ...link, ownerKey })) as {
    seats: { state: string }[];
  };
  assert.ok(seats.every((s) => s.state === "waiting"));
  assert.ok(expiries.every((at) => at - Date.now() > 7 * DAY));
});
