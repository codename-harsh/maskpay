import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/pass/[action]/route";

const call = (action: string, address = "192.0.2.1") =>
  POST(
    new Request("http://localhost/api/pass/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-vercel-forwarded-for": address,
      },
      body: "{}",
    }),
    { params: Promise.resolve({ action }) },
  );

test("made-up actions cannot reset the request limit", async () => {
  let status = 0;
  for (let i = 0; i < 31; i++) status = (await call("create")).status;
  assert.equal(status, 429);
  for (let i = 0; i < 5000; i++)
    assert.equal((await call("nothing" + i)).status, 404);
  assert.equal((await call("create")).status, 429);
});

// Answers like Redis over HTTP. No request leaves the machine.
async function withStore(
  reply: () => Response | Promise<Response>,
  run: (sent: { url: string; auth: string; command: string[] }[]) => unknown,
) {
  const sent: { url: string; auth: string; command: string[] }[] = [];
  const real = globalThis.fetch;
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "fake-token";
  process.env.ENCRYPTION_MASTER_KEY = "a fake key used only by this test file";
  globalThis.fetch = async (input, init) => {
    sent.push({
      url: String(input),
      auth: new Headers(init?.headers).get("authorization")!,
      command: JSON.parse(String(init?.body)),
    });
    return reply();
  };
  try {
    await run(sent);
  } finally {
    globalThis.fetch = real;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.ENCRYPTION_MASTER_KEY;
  }
}

test("a count reached on other instances refuses the first request here", async () => {
  await withStore(
    () => Response.json({ result: [31, 4200] }),
    async (sent) => {
      const response = await call("create", "192.0.2.2");
      assert.equal(response.status, 429);
      assert.equal(response.headers.get("retry-after"), "5");
      assert.equal(sent.length, 1);
      const [{ url, auth, command }] = sent;
      assert.deepEqual(
        [url, auth],
        ["https://redis.invalid", "Bearer fake-token"],
      );
      assert.deepEqual(
        [command[0], command[2], command[4]],
        ["EVAL", "1", "60000"],
      );
      assert.ok(!JSON.stringify(command).includes("192.0.2.2"));
    },
  );
});
test("polling never spends the shared store's quota", async () => {
  await withStore(
    () => Response.json({ result: [9999, 4200] }),
    async (sent) => {
      for (const action of ["events", "status"])
        assert.equal((await call(action, "192.0.2.3")).status, 404);
      assert.equal(sent.length, 0);
    },
  );
});
test("a store that refuses or talks nonsense does not stop requests", async () => {
  for (const reply of [
    () => Response.json({ error: "WRONGPASS" }, { status: 401 }),
    () => new Response("<html>", { status: 502 }),
    () => Response.json({ result: null }),
  ])
    // 404 is the pass service answering an empty body, past the limiter.
    await withStore(reply, async () =>
      assert.equal((await call("preview", "192.0.2.4")).status, 404),
    );
});
