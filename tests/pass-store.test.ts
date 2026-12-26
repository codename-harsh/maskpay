import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

// The real store compresses larger replies, and a compressed reply carries a
// weak ETag that conditional writes never match. The memory store cannot show
// that, so this file fakes the network instead. No request leaves the machine.
process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_teststore_fake";
process.env.ENCRYPTION_MASTER_KEY = "a fake key used only by this test file";
process.env.BLOB_STORE_ID = "teststore";
// Without a token the library searches this machine's files on every call.
process.env.VERCEL_OIDC_TOKEN = [
  "{}",
  JSON.stringify({ exp: Date.now() / 1000 + 86400 }),
  "",
]
  .map((part) => Buffer.from(part).toString("base64url"))
  .join(".");

const text = (size: number) =>
  randomBytes(size).toString("base64url").slice(0, size);
const files = new Map<string, { value: string; etag: string }>();
let lifetimes: number[] = [];
let delay = 0;
const nameOf = (path: string) => path.slice(path.search(/(passes|rooms)\//));

globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
  if (delay) await new Promise((r) => setTimeout(r, Math.random() * delay));
  if (init?.method === "PUT") {
    lifetimes.push(Number(headers.get("x-ttl-days")));
    const name = nameOf(url.searchParams.get("pathname")!);
    const match = headers.get("x-if-match");
    if (match && files.get(name)?.etag !== match)
      return Response.json(
        { error: { code: "precondition_failed", message: "ETag mismatch" } },
        { status: 412 },
      );
    const etag = `"${text(16)}"`;
    files.set(name, { value: String(init.body), etag });
    return Response.json({ url: "", pathname: name, etag });
  }
  const file = files.get(nameOf(url.pathname));
  if (!file) return new Response(null, { status: 404 });
  const packed =
    file.value.length > 1024 && headers.get("accept-encoding") !== "identity";
  return new Response(file.value, {
    headers: { etag: packed ? "W/" + file.etag : file.etag },
  });
};

test("a pass with a long note can still be used and revoked", async () => {
  const { access, create } = await import("../src/lib/passes");
  for (const size of [40, 1400]) {
    const link = { id: text(22), proof: text(43) };
    const { ownerKey } = await create({
      ...link,
      card: text(size),
      vpa: text(60),
      minutes: 5,
      limit: 0,
    });
    await access("use", { ...link, receipt: text(22) });
    assert.deepEqual(await access("revoke", { ...link, ownerKey }), {
      revoked: true,
    });
  }
});
test("stored passes outlive the claim window of a 24-hour pass", () => {
  // Files are deleted at the first midnight UTC after this many days.
  assert.ok(lifetimes.length > 0);
  assert.ok(lifetimes.every((days) => days >= 2));
});
test("20 friends at once on a slow store: nobody is lost or refused", async () => {
  const { access, create } = await import("../src/lib/rooms");
  const link = { id: text(22), proof: text(43) };
  lifetimes = [];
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
  assert.ok(lifetimes.every((days) => days >= 8));
});
