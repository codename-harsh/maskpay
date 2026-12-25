import { timingSafeEqual } from "node:crypto";
import { hash, secret } from "./crypto";
import { read, write, type RecordData } from "./pass-store";
import { limitsIssue } from "./upi-parser";

export class RequestError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export const MAX_MISSES = 5;
// Enough to recognise a retry. A pass allows at most 100 limited uses.
const RECEIPTS = 100;

type Body = Record<string, unknown>;
const matches = (value: string, digest: string) =>
  timingSafeEqual(Buffer.from(hash(value)), Buffer.from(digest));

function text(value: unknown, pattern: RegExp, message: string) {
  if (typeof value !== "string" || !pattern.test(value))
    throw new RequestError(message);
  return value;
}
const outdated = "Invalid or outdated pass. Ask the sender for a new QR.";
const link = (body: Body) => {
  if (
    typeof body.id !== "string" ||
    !/^[\w-]{22}$/.test(body.id) ||
    typeof body.proof !== "string" ||
    !/^[\w-]{43}$/.test(body.proof)
  )
    throw new RequestError(outdated, 404);
  return { id: body.id, proof: body.proof };
};

// The server cannot read these boxes. It only checks their size and alphabet.
function sealed(body: Body) {
  return {
    card: text(body.card, /^[\w-]{40,1400}$/, "Invalid pass fields."),
    vpa: text(body.vpa, /^[\w-]{40,400}$/, "Invalid pass fields."),
    pinHash:
      body.pin === undefined
        ? ""
        : hash(text(body.pin, /^[\w-]{43}$/, "Invalid pass fields.")),
  };
}
function limits(data: RecordData) {
  const { minutes, limit, expires, uses } = data;
  return { minutes, limit, expires, uses, serverTime: Date.now() };
}

export async function create(body: Body) {
  const { id, proof } = link(body);
  const { minutes, limit } = body;
  if (typeof minutes !== "number" || typeof limit !== "number")
    throw new RequestError("Invalid pass fields.");
  const issue = limitsIssue(minutes, limit);
  if (issue) throw new RequestError(issue);
  const ownerKey = secret();
  const data: RecordData = {
    ...sealed(body),
    minutes,
    limit,
    expires: Date.now() + minutes * 60000,
    uses: 0,
    misses: 0,
    receipts: [],
    revoked: false,
    ownerHash: hash(ownerKey),
    proofHash: hash(proof),
  };
  if (!(await write(id, data)))
    throw new RequestError("Please create a new pass.", 409);
  return { ...limits(data), ownerKey };
}

export type Action = "preview" | "use" | "rotate" | "revoke" | "events";

export async function access(action: Action, body: Body) {
  const { id, proof } = link(body);
  for (let retry = 0; retry < 4; retry++) {
    const entry = await read(id);
    if (!entry || !matches(proof, entry.data.proofHash))
      throw new RequestError("This pass is no longer available.", 410);
    const { data, etag } = entry;
    if (data.revoked)
      throw new RequestError("The creator revoked this pass.", 410);
    if (data.expires <= Date.now())
      throw new RequestError("This pass has expired.", 410);

    if (action === "rotate" || action === "revoke" || action === "events") {
      if (
        typeof body.ownerKey !== "string" ||
        !matches(body.ownerKey, data.ownerHash)
      )
        throw new RequestError("Only the creator can manage this pass.", 403);
      if (action === "events")
        return { ...limits(data), locked: data.misses >= MAX_MISSES };
      if (action === "revoke") {
        // Drop the encrypted details at once instead of waiting for cleanup.
        const next = { ...data, revoked: true, card: "", vpa: "", pinHash: "" };
        if (!(await write(id, next, etag))) continue;
        return { revoked: true };
      }
      const next: RecordData = {
        ...data,
        ...sealed(body),
        proofHash: hash(
          text(body.nextProof, /^[\w-]{43}$/, "Invalid pass fields."),
        ),
        expires: Date.now() + data.minutes * 60000,
        uses: 0,
        misses: 0,
        receipts: [],
      };
      if (!(await write(id, next, etag))) continue;
      return limits(next);
    }

    // A lost response must not burn a use. The same receipt gets the same box.
    const receipt =
      action === "use"
        ? hash(text(body.receipt, /^[\w-]{22}$/, "Invalid request."))
        : "";
    if (receipt && data.receipts.includes(receipt)) return { vpa: data.vpa };

    if (data.misses >= MAX_MISSES)
      throw new RequestError(
        "Too many wrong codes. Ask the sender for a new QR.",
        423,
      );
    if (data.limit && data.uses >= data.limit)
      throw new RequestError("This pass has reached its use limit.", 410);
    if (action === "preview")
      return { ...limits(data), card: data.card, pin: !!data.pinHash };

    if (data.pinHash) {
      if (typeof body.pin !== "string" || !matches(body.pin, data.pinHash)) {
        // Count the miss first, so parallel guesses cannot skip the lock.
        const next = { ...data, misses: data.misses + 1 };
        if (!(await write(id, next, etag))) continue;
        const left = MAX_MISSES - next.misses;
        throw new RequestError(
          left
            ? `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.`
            : "Too many wrong codes. Ask the sender for a new QR.",
          left ? 401 : 423,
        );
      }
    }
    const next = {
      ...data,
      uses: data.uses + 1,
      receipts: [...data.receipts, receipt].slice(-RECEIPTS),
    };
    if (!(await write(id, next, etag))) continue;
    if (data.expires <= Date.now())
      throw new RequestError("This pass has expired.", 410);
    return { vpa: data.vpa };
  }
  throw new RequestError("Pass is busy. Try again.", 409);
}
