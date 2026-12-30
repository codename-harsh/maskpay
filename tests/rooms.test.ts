import { test } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_GRACE } from "../src/lib/claims";
import { readNames, type RoomView, type Seat } from "../src/lib/room";
import { shares, type RoomCard } from "../src/lib/room-client";
import { access, create } from "../src/lib/rooms";
import { lock, proof, token, unlock } from "../src/lib/seal";

const DAY = 86400000;
async function issue(seats = 3, days = 1) {
  const link = { id: token(), key: token() };
  const auth = { id: link.id, proof: await proof(link) };
  const sealed = {
    card: await lock(link, "card", { alias: "Demo" }),
    vpa: await lock(link, "vpa", "demo@bank"),
  };
  const { ownerKey } = await create({ ...auth, ...sealed, seats, days });
  const owner = { ...auth, ownerKey };
  const view = async (key = token()) =>
    (await access("view", { ...auth, key })) as RoomView;
  const list = async () =>
    ((await access("manage", owner)) as { seats: Seat[] }).seats;
  const take = (seat: number, key: string) =>
    access("take", { ...auth, seat, key });
  const paid = (key: string, box = "") => access("paid", { ...auth, key, box });
  return { link, auth, sealed, owner, view, list, take, paid };
}
const status = (code: number) => (e: unknown) =>
  (e as { status: number }).status === code;

test("two people tapping one name at once: exactly one gets it", async () => {
  const room = await issue();
  const keys = [token(), token()];
  const results = await Promise.allSettled(keys.map((k) => room.take(1, k)));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const lost = results.find((r) => r.status === "rejected")!;
  assert.ok(status(409)((lost as PromiseRejectedResult).reason));
  assert.deepEqual((await room.view()).taken, [false, true, false]);
});
test("a full room of 20 can take names and claim at the same moment", async () => {
  const room = await issue(20);
  const keys = Array.from({ length: 20 }, token);
  await Promise.all(keys.map((k, i) => room.take(i, k)));
  await Promise.all(keys.map((k) => room.paid(k)));
  const seats = await room.list();
  assert.ok(seats.every((s) => s.taken && s.state === "waiting"));
  for (const [i, k] of keys.entries())
    assert.equal((await room.view(k)).mine?.seat, i);
});
test("the UPI ID is released only after taking a name", async () => {
  const room = await issue();
  const key = token();
  const before = await room.view(key);
  assert.equal(before.mine, null);
  assert.ok(!JSON.stringify(before).includes(room.sealed.vpa));
  assert.deepEqual(await room.take(0, key), { vpa: room.sealed.vpa });
  assert.equal((await room.view(key)).mine?.vpa, room.sealed.vpa);
  assert.ok(!JSON.stringify(await room.view()).includes(room.sealed.vpa));
});
test("repeating a request after a lost reply changes nothing", async () => {
  const room = await issue();
  const key = token();
  await room.take(0, key);
  const first = await room.list();
  await room.take(0, key);
  assert.deepEqual(await room.list(), first);
  await room.paid(key);
  const claimed = await room.list();
  await room.paid(key);
  assert.deepEqual(await room.list(), claimed);
});
test("one device holds one name, and can leave until it claims", async () => {
  const room = await issue();
  const key = token();
  await room.take(0, key);
  await assert.rejects(room.take(1, key), status(409));
  await access("leave", { ...room.auth, key });
  await room.take(1, key);
  assert.deepEqual((await room.view()).taken, [false, true, false]);
  await room.paid(key);
  await assert.rejects(access("leave", { ...room.auth, key }), status(409));
});
test("a friend cannot see what others paid", async () => {
  const room = await issue();
  const key = token();
  await room.take(0, key);
  await room.paid(key, await lock(room.link, "utr/0", "412345678901"));
  const seen = await room.view();
  assert.deepEqual(Object.keys(seen).sort(), [
    "card",
    "expires",
    "mine",
    "serverTime",
    "taken",
  ]);
  assert.equal(seen.mine, null);
});
test("the creator settles exactly the claim that was on screen", async () => {
  const room = await issue();
  const key = token();
  await room.take(0, key);
  await room.paid(key);
  const old = (await room.list())[0].ref;
  const box = await lock(room.link, "utr/0", "412345678901");
  await room.paid(key, box);
  const settle = (ref: string, state: string) =>
    access("settle", { ...room.owner, seat: 0, ref, state });
  await assert.rejects(settle(old, "received"), status(409));
  const now = (await room.list())[0];
  assert.equal(await unlock(room.link, "utr/0", now.box), "412345678901");
  await settle(now.ref, "missing");
  assert.equal((await room.view(key)).mine?.state, "missing");
  // A wrong tap can be corrected without a new claim.
  await settle(now.ref, "received");
  assert.equal((await room.view(key)).mine?.state, "received");
  assert.deepEqual(await room.paid(key), { state: "received" });
});
test("cash can be marked by hand, undone, and blocks a late claim", async () => {
  const room = await issue();
  const key = token();
  const settle = async (seat: number, state: string) =>
    access("settle", {
      ...room.owner,
      seat,
      ref: (await room.list())[seat].ref,
      state,
    });
  await settle(0, "received");
  assert.equal((await room.view()).taken[0], true);
  await assert.rejects(room.take(0, key), status(409));
  // Undo returns to "nothing said yet", since nobody claimed anything.
  await settle(0, "missing");
  assert.equal((await room.list())[0].state, "");
  await room.take(0, key);
  // A claim that lands first makes the creator look again.
  const { ref } = (await room.list())[0];
  await room.paid(key);
  await assert.rejects(
    access("settle", { ...room.owner, seat: 0, ref, state: "received" }),
    status(409),
  );
});
test("a freed name locks out the old device and can be taken again", async () => {
  const room = await issue();
  const [thief, friend] = [token(), token()];
  await room.take(0, thief);
  const seen = (await room.list())[0].ref;
  await room.paid(thief);
  const free = (ref: string) => access("free", { ...room.owner, seat: 0, ref });
  // A claim that arrived a moment earlier must not vanish unseen.
  await assert.rejects(free(seen), status(409));
  await free((await room.list())[0].ref);
  await assert.rejects(room.paid(thief), status(403));
  assert.equal((await room.view(thief)).mine, null);
  await room.take(0, friend);
  assert.equal((await room.list())[0].state, "");
});
test("only the creator can manage, and closing deletes the details", async () => {
  const room = await issue();
  const key = token();
  await room.take(0, key);
  for (const action of ["manage", "settle", "free", "close"] as const)
    await assert.rejects(
      access(action, { ...room.auth, ownerKey: token(), key }),
      status(403),
    );
  await assert.rejects(
    access("view", { id: room.auth.id, proof: "A".repeat(43) }),
    status(410),
  );
  await access("close", room.owner);
  await assert.rejects(room.view(key), status(410));
  await assert.rejects(access("manage", room.owner), status(410));
});
test("names stop at expiry, claims stay open a little longer", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const room = await issue(2, 3);
  const key = token();
  await room.take(0, key);
  t.mock.timers.tick(3 * DAY + 1000);
  await assert.rejects(room.take(1, token()), status(410));
  await assert.rejects(room.view(), status(410));
  await room.paid(key);
  assert.equal((await room.list())[0].state, "waiting");
  assert.equal((await room.view(key)).mine?.state, "waiting");
  t.mock.timers.tick(CLAIM_GRACE);
  await assert.rejects(room.view(key), status(410));
  await assert.rejects(access("manage", room.owner), status(410));
});
test("bad room fields are refused", async () => {
  const link = { id: token(), proof: "A".repeat(43) };
  const good = {
    ...link,
    card: "A".repeat(60),
    vpa: "A".repeat(60),
    seats: 2,
    days: 1,
  };
  for (const bad of [
    { seats: 0 },
    { seats: 21 },
    { seats: 1.5 },
    { days: 2 },
    { days: "1" },
    { card: "<b>" },
    { vpa: "" },
  ])
    await assert.rejects(create({ ...good, ...bad }), status(400));
  const room = await issue(2);
  for (const seat of [-1, 2, 0.5, "0", undefined])
    await assert.rejects(
      access("take", { ...room.auth, seat, key: token() }),
      status(400),
    );
  await assert.rejects(
    access("take", { ...room.auth, seat: 0, key: "short" }),
    status(400),
  );
});
test("the largest room fits in one request", async () => {
  const link = { id: token(), key: token() };
  const card: RoomCard = {
    alias: "अ".repeat(40),
    note: "अ".repeat(80),
    masked: "••••••@" + "b".repeat(64),
    names: Array.from({ length: 20 }, () => "अ".repeat(24)),
    amounts: Array.from({ length: 20 }, () => "9999999.99"),
  };
  const body = {
    id: link.id,
    proof: await proof(link),
    card: await lock(link, "card", card),
    vpa: await lock(link, "vpa", "a".repeat(128) + "@" + "b".repeat(64)),
    seats: 20,
    days: 7,
  };
  await create(body);
  assert.ok(JSON.stringify(body).length <= 4096);
});
test("the summary counts only confirmed money, without rounding drift", () => {
  const amounts = ["0.10", "0.20", "600"];
  assert.deepEqual(shares(amounts, ["received", "received", "waiting"]), {
    total: "600.30",
    received: "0.30",
    settled: 2,
  });
});
test("names are read from lines or commas, without duplicates", () => {
  assert.deepEqual(readNames(" Aman,  Riya  K\n\nZoya, ").names, [
    "Aman",
    "Riya K",
    "Zoya",
  ]);
  assert.equal(readNames("अमन, रिया").issue, "");
  assert.match(readNames("Aman, aman").issue, /same/);
  assert.match(readNames(" , ").issue, /at least one/);
  assert.match(readNames("a".repeat(25)).issue, /24/);
  assert.match(
    readNames(Array.from({ length: 21 }, (_, i) => "p" + i).join()).issue,
    /20/,
  );
});
test("a page nobody touched for five minutes polls less often", async () => {
  const { pace } = await import("../src/lib/usePoll");
  assert.equal(pace(6000, Date.now()), 6000);
  assert.equal(pace(6000, Date.now() - 6 * 60000), 15000);
});
