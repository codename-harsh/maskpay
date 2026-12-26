import { request } from "./browser";
import { validUtr, type Claim, type ClaimState } from "./claims";
import {
  fromHash,
  lock,
  pinCode,
  pinProof,
  proof,
  toHash,
  token,
  unlock,
  type Card,
  type Link,
} from "./seal";
import {
  masked,
  upiUri,
  validate,
  type Limits,
  type Settings,
} from "./upi-parser";

/** Kept in the creator's browser. `key` opens the pass, `ownerKey` controls it. */
export type ManagedPass = Card &
  Link & {
    ownerKey: string;
    sealed: string;
    pin: string;
    minutes: number;
    limit: number;
    expires: number;
    uses: number;
    /** Expiry on this device's clock, which may differ from the server's. */
    until: number;
  };
export type OpenPass = Card &
  Limits & { link: Link; pin: boolean; until: number };

export const passUrl = (pass: Link) => location.origin + "/pay" + toHash(pass);

const local = (limits: Limits) =>
  Date.now() + limits.expires - limits.serverTime;

async function seal(link: Link, card: Card, vpa: string, usePin: boolean) {
  const pin = usePin ? pinCode() : "";
  return {
    pin,
    fields: {
      card: await lock(link, "card", card),
      vpa: await lock(link, "vpa", vpa),
      ...(pin && { pin: await pinProof(link, pin) }),
    },
  };
}

export async function createPass(settings: Settings): Promise<ManagedPass> {
  const { vpa, alias, amount, note, minutes, limit } = settings;
  const link = { id: token(), key: token() };
  const card = { alias, amount, note, masked: masked(vpa) };
  const { pin, fields } = await seal(link, card, vpa, !!settings.pin);
  const data = await request<Limits & { ownerKey: string }>(
    "/api/pass/create",
    { id: link.id, proof: await proof(link), ...fields, minutes, limit },
  );
  return {
    ...card,
    ...link,
    pin,
    sealed: fields.vpa,
    ownerKey: data.ownerKey,
    minutes,
    limit,
    expires: data.expires,
    uses: 0,
    until: local(data),
  };
}

/** A new key makes the old link useless, even though the id stays the same. */
export async function replacePass(pass: ManagedPass): Promise<ManagedPass> {
  const vpa = await unlock<string>(pass, "vpa", pass.sealed);
  const link = { id: pass.id, key: token() };
  const { alias, amount, note } = pass;
  const card = { alias, amount, note, masked: masked(vpa) };
  const { pin, fields } = await seal(link, card, vpa, !!pass.pin);
  const data = await request<Limits>("/api/pass/rotate", {
    id: pass.id,
    proof: await proof(pass),
    ownerKey: pass.ownerKey,
    nextProof: await proof(link),
    ...fields,
  });
  return {
    ...pass,
    ...link,
    pin,
    sealed: fields.vpa,
    expires: data.expires,
    uses: 0,
    until: local(data),
  };
}
export const revokePass = async (pass: ManagedPass) =>
  request("/api/pass/revoke", {
    id: pass.id,
    proof: await proof(pass),
    ownerKey: pass.ownerKey,
  });

export async function openPass(hash: string): Promise<OpenPass> {
  const link = fromHash(hash);
  if (!link)
    throw Error("Invalid or outdated pass. Ask the sender for a new QR.");
  const data = await request<Limits & { card: string; pin: boolean }>(
    "/api/pass/preview",
    { id: link.id, proof: await proof(link) },
  );
  const card = await unlock<Card>(link, "card", data.card);
  return { ...data, ...card, link, until: local(data) };
}
/** Spends one use, then rebuilds the UPI link on the payer's device. */
export async function usePass(pass: OpenPass, receipt: string, pin: string) {
  const { link, alias, amount, note, minutes, limit } = pass;
  const { vpa: box } = await request<{ vpa: string }>("/api/pass/use", {
    id: link.id,
    proof: await proof(link),
    receipt,
    ...(pin && { pin: await pinProof(link, pin) }),
  });
  const vpa = await unlock<string>(link, "vpa", box);
  // The server cannot vet encrypted fields, so the payer's browser does.
  if (validate({ vpa, alias, amount, note, minutes, limit }))
    throw Error("This pass has invalid details. Do not pay.");
  return upiUri(
    { vpa, alias, amount, note },
    "MP" + receipt.replace(/\W|_/g, ""),
  );
}

/** The payer's side of a claim. The receipt shows that this visit spent a use. */
export const sendClaim = async (link: Link, receipt: string, utr: string) =>
  request<{ state: ClaimState }>("/api/pass/claim", {
    id: link.id,
    proof: await proof(link),
    receipt,
    box: await lock(link, "utr", utr),
  });
export const claimState = async (
  link: Link,
  receipt: string,
  patience?: number,
) =>
  request<{ state: ClaimState | "" }>(
    "/api/pass/status",
    { id: link.id, proof: await proof(link), receipt },
    patience,
  );

/** The creator's side. Anything that is not a UTR came from a tampered page. */
export async function readClaim(pass: ManagedPass, claim: Claim) {
  try {
    const utr = await unlock<unknown>(pass, "utr", claim.box);
    return typeof utr === "string" && validUtr(utr) ? utr : "";
  } catch {
    return "";
  }
}
export const resolveClaim = async (
  pass: ManagedPass,
  ref: string,
  state: ClaimState,
) =>
  request("/api/pass/resolve", {
    id: pass.id,
    proof: await proof(pass),
    ownerKey: pass.ownerKey,
    ref,
    state,
  });
