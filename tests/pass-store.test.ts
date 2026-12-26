import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

// The real store compresses larger replies, and a compressed reply carries a
// weak ETag that conditional writes never match. The memory store cannot show
// that, so this file fakes the network instead. No request leaves the machine.
process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_teststore_fake";
process.env.ENCRYPTION_MASTER_KEY = "a fake key used only by this test file";
delete process.env.BLOB_STORE_ID;

const text = (size: number) =>
  randomBytes(size).toString("base64url").slice(0, size);
const files = new Map<string, { value: string; etag: string }>();
const lifetimes: number[] = [];
const nameOf = (path: string) => path.slice(path.indexOf("passes/"));

globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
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
