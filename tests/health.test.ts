import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

// A small Redis that bills like the real one: commands in a script count too.
const records = new Map<string, string>();
let billed = 0;
let broken = "";
let usageBroken = false;
globalThis.fetch = async (_, init) => {
  const [name, ...args] = JSON.parse(String(init?.body)) as string[];
  if (broken) return Response.json({ error: broken }, { status: 400 });
  billed++;
  if (name === "GET")
    return Response.json({ result: records.get(args[0]) ?? null });
  if (name === "MGET")
    return usageBroken
      ? Response.json({ error: "ERR" }, { status: 400 })
      : Response.json({ result: args.map((k) => records.get(k) ?? null) });
  billed += 2;
  const [script, , key, first, second] = args;
  if (script.includes("INCRBY")) {
    const sum = Number(records.get(key) ?? 0) + Number(first);
    records.set(key, String(sum));
  } else if ((records.get(key)?.split(":")[0] ?? "") !== first)
    return Response.json({ result: 0 });
  else records.set(key, second);
  return Response.json({ result: 1 });
};
const login = { url: "https://store.invalid", token: "fake" };
const realNow = Date.now;
const realRandom = Math.random;
let clock = realNow();
Date.now = () => clock;
const day = (ago: number) =>
  "usage/" + new Date(clock - ago * 86400000).toISOString().slice(0, 10);

beforeEach(() => {
  process.env.UPSTASH_REDIS_REST_URL = login.url;
  process.env.UPSTASH_REDIS_REST_TOKEN = login.token;
  process.env.ENCRYPTION_MASTER_KEY = "a fake key used only by this test file";
  process.env.VERCEL_ENV = "preview";
  delete process.env.VERCEL;
  Math.random = realRandom;
  records.clear();
  billed = 0;
  broken = "";
  usageBroken = false;
  // Past the minute for which an answer is kept.
  clock += 61000;
});
const ask = async () => {
  // Imported late, because the store looks for its address while loading.
  const { GET } = await import("../src/app/api/health/route");
  const response = await GET();
  return [response.status, await response.json()];
};

test("a working store is healthy, and a second check replaces the first", async () => {
  assert.deepEqual(await ask(), [200, { store: "ok", quota: "ok" }]);
  const first = records.get("preview/health/probe");
  clock += 61000;
  assert.deepEqual(await ask(), [200, { store: "ok", quota: "ok" }]);
  assert.ok(first && records.get("preview/health/probe") !== first);
});
test("a store that refuses is reported as down, without its reason", async () => {
  broken = "ERR max requests limit exceeded";
  assert.deepEqual(await ask(), [503, { store: "down", quota: "unknown" }]);
});
test("repeated calls do not use up the quota", async () => {
  await ask();
  const once = billed;
  await Promise.all(Array.from({ length: 50 }, ask));
  assert.equal(billed, once);
});
test("the warning comes at 60%, adding up the last 31 days only", async () => {
  records.set(day(0), "150000");
  records.set(day(30), "149000");
  records.set(day(31), "400000");
  assert.deepEqual(await ask(), [200, { store: "ok", quota: "ok" }]);
  clock += 61000;
  records.set(day(30), "150000");
  assert.deepEqual(await ask(), [200, { store: "ok", quota: "high" }]);
});
test("an unreadable count is not reported as fine", async () => {
  usageBroken = true;
  assert.deepEqual(await ask(), [200, { store: "ok", quota: "unknown" }]);
});
test("the estimate stays close to what the store bills", async () => {
  const { command, usedCommands } = await import("../src/lib/redis");
  process.env.VERCEL = "1";
  // A fixed sequence, so this test cannot fail by chance.
  let seed = 7;
  Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    await command(login, ["GET", "x"], 1000);
    if (i % 4 === 0)
      await command(login, ["EVAL", "save", "1", "x", "?", ""], 1000, 3);
  }
  const real = billed;
  const estimate = await usedCommands(login);
  assert.ok(
    Math.abs(estimate - real) < real * 0.05,
    `estimated ${estimate}, billed ${real}`,
  );
});
test("a count that cannot be stored does not fail the command", async () => {
  const { command } = await import("../src/lib/redis");
  process.env.VERCEL = "1";
  Math.random = () => 0;
  const reply = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (String(init?.body).includes("INCRBY")) throw new TypeError("dropped");
    return reply(input, init);
  };
  try {
    records.set("x", "here");
    assert.equal(await command(login, ["GET", "x"], 1000), "here");
  } finally {
    globalThis.fetch = reply;
  }
});
