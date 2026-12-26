import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/pass/[action]/route";

const call = (action: string) =>
  POST(
    new Request("http://localhost/api/pass/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-vercel-forwarded-for": "192.0.2.1",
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
