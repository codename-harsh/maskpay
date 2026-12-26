import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { limit, type Counter } from "../src/lib/limiter";

// Stands in for the shared store. It answers late, as a network would, but
// counts in one step, as Redis INCR does.
function store() {
  const rows = new Map<string, { count: number; until: number }>();
  const counter: Counter = {
    async hit(key, windowMs) {
      const now = Date.now();
      let row = rows.get(key);
      if (!row || row.until <= now)
        rows.set(key, (row = { count: 0, until: now + windowMs }));
      const answer = { count: ++row.count, resetsIn: row.until - now };
      await new Promise((resolve) => setImmediate(resolve));
      return answer;
    },
  };
  return { counter, keys: () => [...rows.keys()] };
}
const secret = "a fake secret used only by this test file";
const rule = {
  action: "use",
  address: "192.0.2.10",
  max: 3,
  windowMs: 60000,
};
const send = async (counter: Counter, times: number, extra = {}) => {
  const all = [];
  for (let i = 0; i < times; i++)
    all.push(await limit(counter, secret, { ...rule, ...extra }));
  return all.map((d) => d.allowed);
};

test("allows up to the limit, then refuses and says when to return", async () => {
  const { counter } = store();
  assert.deepEqual(await send(counter, 4), [true, true, true, false]);
  const { retryAfter } = await limit(counter, secret, rule);
  assert.ok(Number.isInteger(retryAfter), "whole seconds");
  assert.ok(retryAfter >= 1 && retryAfter <= 60);
});
test("two addresses, or two actions, never share a count", async () => {
  const { counter } = store();
  await send(counter, 4);
  assert.deepEqual(await send(counter, 1, { address: "192.0.2.11" }), [true]);
  assert.deepEqual(await send(counter, 1, { action: "create" }), [true]);
  // Joining the parts carelessly makes these two look the same.
  await send(counter, 4, { action: "a", address: "b:c" });
  assert.deepEqual(await send(counter, 1, { action: "a:b", address: "c" }), [
    true,
  ]);
});
test("a refused caller who keeps trying still gets back in on time", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const { counter } = store();
  await send(counter, 4);
  t.mock.timers.tick(59_000);
  assert.deepEqual(await send(counter, 1), [false]);
  t.mock.timers.tick(1000);
  assert.deepEqual(await send(counter, 1), [true]);
});
test("a wait of under a second is never reported as zero", async () => {
  const counter: Counter = { hit: async () => ({ count: 9, resetsIn: 40 }) };
  assert.deepEqual(await limit(counter, secret, rule), {
    allowed: false,
    retryAfter: 1,
  });
});
test("requests arriving together on many instances share one limit", async () => {
  const { counter } = store();
  const all = await Promise.all(
    Array.from({ length: 50 }, () => limit(counter, secret, rule)),
  );
  assert.equal(all.filter((d) => d.allowed).length, 3);
});
test("the store never sees the address, or a hash anyone could reverse", async () => {
  const { counter, keys } = store();
  await send(counter, 1);
  const [key] = keys();
  assert.ok(!key.includes(rule.address));
  // There are only four billion IPv4 addresses, so a plain hash is a lookup.
  for (const encoding of ["hex", "base64", "base64url"] as const)
    assert.ok(
      !key.includes(createHash("sha256").update(rule.address).digest(encoding)),
    );
  await limit(counter, "another secret", rule);
  assert.equal(keys().length, 2, "the secret must change the key");
});
test("a broken store lets payments through", async () => {
  const counter: Counter = {
    hit: async () => {
      throw Error("store down");
    },
  };
  assert.deepEqual(await send(counter, 5), Array(5).fill(true));
});
test("a silent store cannot hold a payment for more than half a second", async () => {
  const counter: Counter = { hit: () => new Promise(() => {}) };
  // Keeps the process alive if the timer inside limit() is unref'd.
  const alive = setTimeout(() => {}, 2000);
  const started = Date.now();
  const outcome = await Promise.race([
    limit(counter, secret, rule).then((d) => d.allowed),
    new Promise((resolve) => setTimeout(resolve, 1500, "still waiting")),
  ]);
  clearTimeout(alive);
  assert.equal(outcome, true);
  assert.ok(Date.now() - started < 700);
});
