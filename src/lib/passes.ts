import { randomBytes } from "node:crypto";
import { hash, secret } from "./crypto";
import { read, write, type RecordData } from "./pass-store";
import { masked, validate, upiUri, type PublicPass } from "./upi-parser";

export class RequestError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function preview(data: RecordData): PublicPass {
  const { alias, amount, note, vpa, minutes, limit, expires, uses } = data;
  return {
    alias,
    amount,
    note,
    masked: masked(vpa),
    minutes,
    limit,
    expires,
    uses,
  };
}
export async function create(body: Record<string, unknown>) {
  const { vpa, alias, amount = "", note = "", minutes = 15, limit = 0 } = body;
  if (
    typeof vpa !== "string" ||
    typeof alias !== "string" ||
    typeof amount !== "string" ||
    typeof note !== "string" ||
    typeof minutes !== "number" ||
    typeof limit !== "number"
  )
    throw new RequestError("Invalid pass fields.");
  const settings = {
    vpa: vpa.trim(),
    alias: alias.trim(),
    amount,
    note: note.trim(),
    minutes,
    limit,
  };
  const issue = validate(settings);
  if (issue) throw new RequestError(issue);
  const id = secret(),
    share = secret(),
    ownerKey = secret();
  const data: RecordData = {
    ...settings,
    expires: Date.now() + minutes * 60000,
    uses: 0,
    revoked: false,
    ownerHash: hash(ownerKey),
    shareHash: hash(share),
  };
  if (!(await write(id, data)))
    throw new RequestError("Please create a new pass.", 409);
  return { ...preview(data), token: id + "." + share, ownerKey };
}

export async function access(
  token: unknown,
  action: "preview" | "use" | "rotate" | "revoke" | "events",
  ownerKey?: unknown,
) {
  if (typeof token !== "string" || !/^[\w-]{32}\.[\w-]{32}$/.test(token))
    throw new RequestError(
      "Invalid or outdated pass. Ask the sender for a new QR.",
      404,
    );
  const [id, share] = token.split(".");
  for (let retry = 0; retry < 4; retry++) {
    const entry = await read(id);
    if (!entry || entry.data.shareHash !== hash(share))
      throw new RequestError("This pass is no longer available.", 410);
    const { data, etag } = entry;
    if (data.revoked)
      throw new RequestError("The creator revoked this pass.", 410);
    if (data.expires <= Date.now())
      throw new RequestError("This pass has expired.", 410);
    if (action === "rotate" || action === "revoke" || action === "events") {
      if (typeof ownerKey !== "string" || hash(ownerKey) !== data.ownerHash)
        throw new RequestError("Only the creator can manage this pass.", 403);
      if (action === "events")
        return { uses: data.uses, limit: data.limit, expires: data.expires };
      const replacement = secret();
      const next =
        action === "revoke"
          ? { ...data, revoked: true }
          : {
              ...data,
              shareHash: hash(replacement),
              expires: Date.now() + data.minutes * 60000,
              uses: 0,
            };
      if (!(await write(id, next, etag))) continue;
      return action === "revoke"
        ? { revoked: true }
        : { ...preview(next), token: id + "." + replacement, ownerKey };
    }
    if (data.limit && data.uses >= data.limit)
      throw new RequestError("This pass has reached its use limit.", 410);
    if (action === "preview") return preview(data);
    if (!(await write(id, { ...data, uses: data.uses + 1 }, etag))) continue;
    if (data.expires <= Date.now())
      throw new RequestError("This pass has expired.", 410);
    return { uri: upiUri(data, "MP" + randomBytes(12).toString("hex")) };
  }
  throw new RequestError("Pass is busy. Try again.", 409);
}
