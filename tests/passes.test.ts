import { test } from "node:test";
import assert from "node:assert/strict";
import { access, create } from "../src/lib/passes";
import {
  parseUpi,
  splitAmount,
  upiUri,
  validAmount,
} from "../src/lib/upi-parser";
import { jsonBody } from "../src/lib/api";

const draft = {
  vpa: "sample@bank",
  alias: "A & B",
  amount: "20.50",
  note: "Tea + 10% tip",
  limit: 1,
  minutes: 15,
};
test("UPI fields round-trip once, including punctuation and Unicode", () => {
  const uri = upiUri({ ...draft, note: "₹50 + 10% tip" }, "MP1234");
  assert.deepEqual(parseUpi(uri), {
    vpa: draft.vpa,
    alias: draft.alias,
    note: "₹50 + 10% tip",
    amount: "20.50",
  });
});
test("reject ambiguous or invalid UPI input", () => {
  for (const value of [
    "upi://pay?pa=invalid",
    "upi://pay?pa=first@bank&pa=next@bank",
    "upi://pay?pa=first@bank&cu=USD",
    "https://wrong.example",
    "name@@bank",
    "upi://payee?pa=first@bank",
  ])
    assert.equal(parseUpi(value), null);
  for (const value of [
    "NaN",
    "0",
    "-1",
    "0.001",
    "1e8",
    "Infinity",
    "1&pa=other@bank",
  ])
    assert.equal(validAmount(value), false);
});
test("bill split rounds up to paise, including tip", () => {
  assert.equal(splitAmount("100", 3, 0), "33.34");
  assert.equal(splitAmount("100", 4, 15), "28.75");
  assert.equal(splitAmount("123", 0, 10), "");
});
test("bad settings and oversized JSON requests fail", async () => {
  for (const value of [
    { vpa: "a@" },
    { alias: "" },
    { amount: -1 },
    { limit: 2.1 },
    { minutes: 1441 },
    { note: "a".repeat(81) },
  ])
    await assert.rejects(create({ ...draft, ...value }), { status: 400 });
  const request = new Request("http://localhost/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "a".repeat(4097),
  });
  await assert.rejects(jsonBody(request), { status: 413 });
});
test("previews omit private values and leave a single use available under contention", async () => {
  const pass = await create(draft);
  assert.ok(!JSON.stringify(pass).includes(draft.vpa));
  for (let i = 0; i < 3; i++) {
    const info = await access(pass.token, "preview");
    assert.ok(!("uri" in info || "vpa" in info || "ownerKey" in info));
  }
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, () => access(pass.token, "use")),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(access(pass.token, "preview"), { status: 410 });
});
test("management requires the owner key and old passes stay disabled", async () => {
  const pass = await create(draft);
  await assert.rejects(access(pass.token, "revoke"), { status: 403 });
  await assert.rejects(access(pass.token, "rotate", "other"), { status: 403 });
  const rotated = await access(pass.token, "rotate", pass.ownerKey);
  assert.ok("token" in rotated);
  await assert.rejects(access(pass.token, "use"), { status: 410 });
  await access(rotated.token, "revoke", pass.ownerKey);
  await assert.rejects(access(rotated.token, "use"), { status: 410 });
});
test("server clock enforces expiry even if a pass was already opened", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const pass = await create(draft);
  await access(pass.token, "preview");
  t.mock.timers.tick(15 * 60 * 1000);
  await assert.rejects(access(pass.token, "use"), { status: 410 });
});
test("event counts belong to the creator and do not disclose the recipient", async () => {
  const pass = await create({ ...draft, limit: 3 });
  await assert.rejects(access(pass.token, "events", "wrong"), { status: 403 });
  await access(pass.token, "use");
  const info = await access(pass.token, "events", pass.ownerKey);
  assert.deepEqual(info, { uses: 1, limit: 3, expires: pass.expires });
});
test("old query-based links cannot pass as a current request", async () => {
  await assert.rejects(access("mp_8f92a1c0", "preview"), { status: 404 });
});
