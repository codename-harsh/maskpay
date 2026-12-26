import { request } from "./browser";
import { CLAIM_GRACE, validUtr } from "./claims";
import type { RoomView, Seat, SeatState } from "./room";
import { lock, proof, toHash, token, unlock, type Link } from "./seal";
import { masked, upiUri, validate, type Payment } from "./upi-parser";

export type RoomCard = {
  alias: string;
  note: string;
  masked: string;
  names: string[];
  /** One per name. Everyone with the link can see them. */
  amounts: string[];
};
/** Kept in the creator's browser. `ownerKey` controls the room. */
export type ManagedRoom = RoomCard & Link & { ownerKey: string; until: number };
export type OpenRoom = RoomCard & {
  taken: boolean[];
  until: number;
  mine: { seat: number; state: SeatState; uri: string } | null;
};

/** The details cannot be opened or make no sense. Trying again will not help. */
export class BadRoom extends Error {
  constructor() {
    super("This room has invalid details. Do not pay.");
  }
}
export const roomsKey = "maskpay_rooms_v1";
export const seatsKey = "maskpay_seats_v1";
export const roomUrl = (room: Link) => location.origin + "/room" + toHash(room);

const auth = async (link: Link) => ({ id: link.id, proof: await proof(link) });
/** Expiry on this device's clock, which may differ from the server's. */
const local = (limits: { expires: number; serverTime: number }) =>
  Date.now() + limits.expires - limits.serverTime;

/** "600" when everyone owes the same, otherwise "". */
export const sameAmount = (amounts: string[]) =>
  amounts.every((a) => Number(a) === Number(amounts[0])) ? amounts[0] : "";
/** Adds in paise, because rupees as decimals drift. */
export function shares(amounts: string[], states: SeatState[]) {
  const paise = amounts.map((a) => Math.round(Number(a) * 100));
  const sum = (list: number[]) =>
    (list.reduce((a, b) => a + b, 0) / 100).toFixed(2);
  const received = paise.filter((_, i) => states[i] === "received");
  return {
    total: sum(paise),
    received: sum(received),
    settled: received.length,
  };
}

// Creator

export function readRooms(): ManagedRoom[] {
  try {
    const list = JSON.parse(localStorage.getItem(roomsKey) || "[]");
    return (Array.isArray(list) ? list : []).filter(
      (r) =>
        r &&
        typeof r.id === "string" &&
        typeof r.key === "string" &&
        typeof r.ownerKey === "string" &&
        Array.isArray(r.names) &&
        Array.isArray(r.amounts) &&
        r.until + CLAIM_GRACE > Date.now(),
    );
  } catch {
    return [];
  }
}
export async function createRoom(
  { vpa, alias, note }: Omit<Payment, "amount">,
  names: string[],
  amounts: string[],
  days: number,
): Promise<ManagedRoom> {
  const link = { id: token(), key: token() };
  const card: RoomCard = { alias, note, masked: masked(vpa), names, amounts };
  const data = await request<{
    ownerKey: string;
    expires: number;
    serverTime: number;
  }>("/api/room/create", {
    ...(await auth(link)),
    card: await lock(link, "card", card),
    vpa: await lock(link, "vpa", vpa),
    seats: names.length,
    days,
  });
  return { ...card, ...link, ownerKey: data.ownerKey, until: local(data) };
}
/** Each seat with its UTR opened. An unreadable one came from a tampered page. */
export async function readSeats(room: ManagedRoom, patience?: number) {
  const { seats } = await request<{ seats: Seat[] }>(
    "/api/room/manage",
    { ...(await auth(room)), ownerKey: room.ownerKey },
    patience,
  );
  return Promise.all(
    seats.map(async (seat, i) => {
      const utr = seat.box
        ? await unlock<unknown>(room, `utr/${i}`, seat.box).catch(() => "")
        : "";
      return {
        ...seat,
        utr: typeof utr === "string" && validUtr(utr) ? utr : "",
      };
    }),
  );
}
export type OpenSeat = Awaited<ReturnType<typeof readSeats>>[number];
export const manageRoom = async (
  room: ManagedRoom,
  action: "settle" | "free" | "close",
  fields: { seat?: number; ref?: string; state?: SeatState } = {},
) =>
  request("/api/room/" + action, {
    ...(await auth(room)),
    ownerKey: room.ownerKey,
    ...fields,
  });

// Friend

/** This device's key for a room. It is what holds the name. */
export function seatKey(id: string) {
  try {
    return JSON.parse(localStorage.getItem(seatsKey)!)?.[id]?.key as
      string | undefined;
  } catch {
    return undefined;
  }
}
function keepSeatKey(id: string, key: string, until: number) {
  try {
    const all: Record<string, { key: string; until: number }> = JSON.parse(
      localStorage.getItem(seatsKey) || "{}",
    );
    const current = Object.entries(all).filter(
      ([, seat]) => seat.until + CLAIM_GRACE > Date.now(),
    );
    localStorage.setItem(
      seatsKey,
      JSON.stringify({ ...Object.fromEntries(current), [id]: { key, until } }),
    );
  } catch {}
}
export async function openRoom(
  link: Link,
  key: string,
  /** One per visit, for the UPI link. */
  reference: string,
  patience?: number,
): Promise<OpenRoom> {
  const view = await request<RoomView>(
    "/api/room/view",
    { ...(await auth(link)), key },
    patience,
  );
  const card = await unlock<RoomCard>(link, "card", view.card).catch(
    () => null,
  );
  const seats = view.taken.length;
  if (card?.names?.length !== seats || card.amounts?.length !== seats)
    throw new BadRoom();
  const { alias, note } = card;
  let mine: OpenRoom["mine"] = null;
  if (view.mine) {
    const vpa = await unlock<string>(link, "vpa", view.mine.vpa).catch(
      () => "",
    );
    const amount = card.amounts[view.mine.seat];
    // The server cannot vet encrypted fields, so the payer's browser does.
    if (!amount || validate({ vpa, alias, amount, note, minutes: 1, limit: 0 }))
      throw new BadRoom();
    const { seat, state } = view.mine;
    mine = {
      seat,
      state,
      uri: upiUri(
        { vpa, alias, amount, note },
        "MP" + reference.replace(/\W|_/g, ""),
      ),
    };
  }
  return { ...card, taken: view.taken, until: local(view), mine };
}
export async function takeSeat(
  link: Link,
  key: string,
  seat: number,
  until: number,
) {
  // Saved first. If the reply is lost, this device still owns the name.
  keepSeatKey(link.id, key, until);
  await request("/api/room/take", { ...(await auth(link)), key, seat });
}
export const leaveSeat = async (link: Link, key: string) =>
  request("/api/room/leave", { ...(await auth(link)), key });
export const claimSeat = async (
  link: Link,
  key: string,
  seat: number,
  utr: string,
) =>
  request<{ state: SeatState }>("/api/room/paid", {
    ...(await auth(link)),
    key,
    box: utr ? await lock(link, `utr/${seat}`, utr) : "",
  });
