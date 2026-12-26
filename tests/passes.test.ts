import { test } from "node:test";
import assert from "node:assert/strict";
import { access, create, MAX_MISSES } from "../src/lib/passes";
import { read } from "../src/lib/pass-store";
import {
  exposure,
  masked,
  parseUpi,
  rupees,
  splitAmount,
  upiUri,
  validAmount,
} from "../src/lib/upi-parser";
import {
  fromHash,
  lock,
  pinCode,
  pinProof,
  proof,
  toHash,
  token,
  unlock,
} from "../src/lib/seal";
import { jsonBody } from "../src/lib/api";
import { CLAIM_GRACE, validUtr, type Claim } from "../src/lib/claims";

const vpa = "sample@bank";
const card = {
  alias: "A & B",
  amount: "20.50",
  note: "Tea",
  masked: masked(vpa),
};
async function issue({ limit = 1, minutes = 15, pin = "" } = {}) {
  const link = { id: token(), key: token() };
  const auth = { id: link.id, proof: await proof(link) };
  const sealed = {
    card: await lock(link, "card", card),
    vpa: await lock(link, "vpa", vpa),
    ...(pin && { pin: await pinProof(link, pin) }),
  };
  const made = await create({ ...auth, ...sealed, minutes, limit });
  return { link, auth, sealed, ...made };
}
const spend = (auth: object, extra = {}) =>
  access("use", { ...auth, receipt: token(), ...extra });

test("UPI fields round-trip once, including punctuation and Unicode", () => {
  const draft = { vpa, alias: "A & B", amount: "20.50", note: "₹50 + 10% tip" };
  assert.deepEqual(parseUpi(upiUri(draft, "MP1234")), draft);
});
test("an early payer can still claim after 150 more uses", async () => {
  const { auth, link } = await issue({ limit: 0 });
  const receipt = token();
  await access("use", { ...auth, receipt });
  for (let i = 0; i < 150; i++) await spend(auth);
  const box = await lock(link, "utr", "412345678901");
  assert.deepEqual(await access("claim", { ...auth, receipt, box }), {
    state: "waiting",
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
test("rupees show both paise digits or none", () => {
  assert.equal(rupees("20.5"), "₹20.50");
  assert.equal(rupees("1200"), "₹1,200");
  assert.equal(rupees(""), "Open amount");
});
test("exposure check lists carried fields and spots phone-number IDs", () => {
  const { found, phone } = exposure(
    "upi://pay?pa=9876543210@bank&pn=Asha%20Rao&mc=5411&zz=1",
  );
  assert.equal(phone, true);
  assert.deepEqual(
    found.map((f) => f.label),
    ["UPI ID", "Name", "Merchant code"],
  );
  assert.equal(exposure("upi://pay?pa=asha@bank").phone, false);
  assert.deepEqual(exposure("not a url").found, []);
});
test("links parse strictly and codes are always four digits", () => {
  const link = { id: token(), key: token() };
  assert.deepEqual(fromHash(toHash(link)), link);
  for (const value of ["", "#", "#a.b", toHash(link) + ".x", "#" + link.id])
    assert.equal(fromHash(value), null);
  for (let i = 0; i < 200; i++) assert.match(pinCode(), /^\d{4}$/);
});
test("the stored record never contains the link key, UPI ID, name, amount or code", async () => {
  const pass = await issue({ pin: "4821" });
  const stored = JSON.stringify((await read(pass.link.id))!.data);
  for (const value of [pass.link.key, vpa, card.alias, card.amount, "4821"])
    assert.ok(!stored.includes(value), value);
});
test("boxes open only with their key, id and label", async () => {
  const { link, sealed } = await issue();
  assert.equal(await unlock(link, "vpa", sealed.vpa), vpa);
  await assert.rejects(unlock({ ...link, key: token() }, "vpa", sealed.vpa));
  await assert.rejects(unlock({ ...link, id: token() }, "vpa", sealed.vpa));
  await assert.rejects(unlock(link, "card", sealed.vpa));
  const last = sealed.vpa.at(-3) === "A" ? "B" : "A";
  await assert.rejects(
    unlock(link, "vpa", sealed.vpa.slice(0, -3) + last + sealed.vpa.slice(-2)),
  );
});
test("bad settings and oversized JSON requests fail", async () => {
  const { sealed } = await issue();
  const valid = { ...sealed, minutes: 15, limit: 1 };
  for (const value of [
    { limit: 2.1 },
    { limit: 101 },
    { minutes: 1441 },
    { minutes: "15" },
    { card: "<script>" },
    { vpa: "a".repeat(401) },
    { pin: "1234" },
  ]) {
    const link = { id: token(), key: token() };
    await assert.rejects(
      create({ id: link.id, proof: await proof(link), ...valid, ...value }),
      { status: 400 },
    );
  }
  const request = new Request("http://localhost/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "a".repeat(4097),
  });
  await assert.rejects(jsonBody(request), { status: 413 });
});
test("an existing id cannot be overwritten", async () => {
  const { auth, sealed } = await issue();
  await assert.rejects(create({ ...auth, ...sealed, minutes: 5, limit: 1 }), {
    status: 409,
  });
});
test("previews hold back the ID and one use survives contention", async () => {
  const { auth, sealed } = await issue();
  for (let i = 0; i < 3; i++) {
    const info = await access("preview", auth);
    assert.ok(!("vpa" in info || "ownerKey" in info));
  }
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, () => spend(auth)),
  );
  const won = results.filter((r) => r.status === "fulfilled");
  assert.equal(won.length, 1);
  assert.deepEqual(won[0].value, { vpa: sealed.vpa });
  await assert.rejects(access("preview", auth), { status: 410 });
});
test("repeating a receipt returns the same box without spending another use", async () => {
  const { auth, sealed, ownerKey } = await issue({ limit: 1 });
  const receipt = token();
  const first = await access("use", { ...auth, receipt });
  assert.deepEqual(await access("use", { ...auth, receipt }), first);
  assert.deepEqual(first, { vpa: sealed.vpa });
  const info = await access("events", { ...auth, ownerKey });
  assert.ok("uses" in info && info.uses === 1);
  await assert.rejects(spend(auth), { status: 410 });
});
test("a code is required and five misses lock the pass, even in parallel", async () => {
  const { link, auth, ownerKey } = await issue({ limit: 0, pin: "4821" });
  await assert.rejects(spend(auth), { status: 401 });
  await spend(auth, { pin: await pinProof(link, "4821") });
  const wrong = await pinProof(link, "0000");
  for (let i = 0; i < 20; i++)
    await Promise.allSettled([1, 2, 3].map(() => spend(auth, { pin: wrong })));
  await assert.rejects(spend(auth, { pin: await pinProof(link, "4821") }), {
    status: 423,
  });
  const { misses, uses } = (await read(link.id))!.data;
  assert.deepEqual([misses, uses], [MAX_MISSES, 1]);
  const info = await access("events", { ...auth, ownerKey });
  assert.ok("locked" in info && info.locked);
});
test("management requires the owner key, and replaced or revoked links stay dead", async () => {
  const { link, auth, ownerKey } = await issue();
  await assert.rejects(access("revoke", auth), { status: 403 });
  await assert.rejects(access("events", { ...auth, ownerKey: "other" }), {
    status: 403,
  });
  const next = { id: link.id, key: token() };
  const nextProof = await proof(next);
  await access("rotate", {
    ...auth,
    ownerKey,
    nextProof,
    card: await lock(next, "card", card),
    vpa: await lock(next, "vpa", vpa),
  });
  await assert.rejects(spend(auth), { status: 410 });
  const renewed = { id: link.id, proof: nextProof };
  await access("revoke", { ...renewed, ownerKey });
  await assert.rejects(spend(renewed), { status: 410 });
  const { data } = (await read(link.id))!;
  assert.deepEqual([data.card, data.vpa], ["", ""]);
});
test("server clock enforces expiry even if a pass was already opened", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { auth } = await issue();
  await access("preview", auth);
  t.mock.timers.tick(15 * 60 * 1000);
  await assert.rejects(spend(auth), { status: 410 });
});
const utr = "412345678901";
async function claimed(options = {}) {
  const pass = await issue(options);
  const receipt = token();
  await access("use", { ...pass.auth, receipt });
  const send = async (value = utr, as = receipt) =>
    access("claim", {
      ...pass.auth,
      receipt: as,
      box: await lock(pass.link, "utr", value),
    });
  const owner = { ...pass.auth, ownerKey: pass.ownerKey };
  const claims = async () =>
    ((await access("events", owner)) as { claims: Claim[] }).claims;
  const status = () => access("status", { ...pass.auth, receipt });
  return { ...pass, receipt, send, owner, claims, status };
}
test("only someone who spent a use can claim, and only the owner sees the UTR", async () => {
  const { link, auth, send, claims, status } = await claimed({ limit: 2 });
  await assert.rejects(send(utr, token()), { status: 403 });
  assert.deepEqual(await status(), { state: "" });
  assert.deepEqual(await send(), { state: "waiting" });
  const [claim] = await claims();
  assert.equal(await unlock(link, "utr", claim.box), utr);
  assert.ok(!JSON.stringify((await read(link.id))!.data).includes(utr));
  assert.ok(!("claims" in (await access("preview", auth))));
  assert.deepEqual(await status(), { state: "waiting" });
  await assert.rejects(access("events", auth), { status: 403 });
});
test("a decision applies only to the number the owner saw", async () => {
  const { auth, send, owner, claims, status } = await claimed();
  await send();
  const [old] = await claims();
  await send("999999999999");
  const list = await claims();
  assert.equal(list.length, 1);
  const decide = (ref: string, state: string, who: object = owner) =>
    access("resolve", { ...who, ref, state });
  await assert.rejects(decide(old.ref, "received"), { status: 409 });
  await assert.rejects(decide(list[0].ref, "received", auth), { status: 403 });
  await assert.rejects(decide(list[0].ref, "verified"), { status: 400 });
  await decide(list[0].ref, "missing");
  assert.deepEqual(await status(), { state: "missing" });
  await send();
  await decide((await claims())[0].ref, "received");
  // A confirmed claim cannot be swapped for another number.
  assert.deepEqual(await send("999999999999"), { state: "received" });
  assert.equal((await claims())[0].state, "received");
});
test("claims from many payers survive arriving together", async () => {
  const { auth, link, claims } = await claimed({ limit: 0 });
  const receipts = [token(), token(), token()];
  for (const receipt of receipts) await access("use", { ...auth, receipt });
  await Promise.all(
    receipts.map(async (receipt) =>
      access("claim", { ...auth, receipt, box: await lock(link, "utr", utr) }),
    ),
  );
  assert.equal((await claims()).length, 3);
});
test("a claim can arrive shortly after expiry, but the ID stays closed", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { auth, receipt, send, claims, status } = await claimed();
  t.mock.timers.tick(15 * 60000 + 1);
  await assert.rejects(access("use", { ...auth, receipt }), { status: 410 });
  assert.deepEqual(await send(), { state: "waiting" });
  assert.equal((await claims()).length, 1);
  t.mock.timers.tick(CLAIM_GRACE);
  await assert.rejects(send(), { status: 410 });
  await assert.rejects(status(), { status: 410 });
});
test("switching off removes claims, and a UTR is exactly 12 digits", async () => {
  const { auth, link, send, owner, receipt } = await claimed();
  await send();
  await assert.rejects(access("claim", { ...auth, receipt, box: utr }), {
    status: 400,
  });
  await access("revoke", owner);
  assert.deepEqual((await read(link.id))!.data.claims, []);
  await assert.rejects(send(), { status: 410 });
  for (const value of ["", "12345678901", utr + "1", "41234567890a"])
    assert.equal(validUtr(value), false);
});
test("old link formats and guessed proofs are refused", async () => {
  const { auth } = await issue();
  await assert.rejects(access("preview", { id: "mp_8f92a1c0" }), {
    status: 404,
  });
  await assert.rejects(access("preview", { ...auth, proof: "A".repeat(43) }), {
    status: 410,
  });
});
