import { CLAIM_GRACE } from "./claims";
import { hash, secret } from "./crypto";
import { RequestError } from "./passes";
import { MAX_SEATS, ROOM_DAYS, type RoomView, type Seat } from "./room";
import { load, save, type Place } from "./store";

// A split room is one record: the encrypted details and one seat per name.
// The server knows seat numbers and states. The names are inside `card`.
type StoredSeat = Omit<Seat, "taken"> & {
  /** Hash of the key on the friend's device, or "" while the name is free. */
  holder: string;
};
type Room = {
  card: string;
  vpa: string;
  seats: StoredSeat[];
  expires: number;
  closed: boolean;
  ownerHash: string;
  proofHash: string;
};
const DAY = 86400000;
// A write fails only if another one landed first. When everyone acts at once,
// each friend writes once, so this many tries always gets through.
const TRIES = MAX_SEATS + 5;

type Body = Record<string, unknown>;
const place = (id: string): Place => ({
  folder: "rooms",
  id,
  scope: "rooms/" + id,
});
const write = (id: string, room: Room, etag?: string) => {
  const expires = room.expires + CLAIM_GRACE;
  const ttlDays = Math.max(1, Math.ceil((expires - Date.now()) / DAY));
  return save(place(id), room, { expires, ttlDays }, etag);
};
const pause = (retry: number) =>
  new Promise((done) =>
    setTimeout(done, Math.random() * Math.min(400, 25 * 2 ** retry)),
  );

const invalid = "Invalid room request.";
function text(value: unknown, pattern: RegExp, message = invalid, code = 400) {
  if (typeof value !== "string" || !pattern.test(value))
    throw new RequestError(message, code);
  return value;
}
const link = (body: Body) => {
  const outdated = "Invalid or outdated room link. Ask for a new one.";
  return {
    id: text(body.id, /^[\w-]{22}$/, outdated, 404),
    proofHash: hash(text(body.proof, /^[\w-]{43}$/, outdated, 404)),
  };
};
const empty = (): StoredSeat => ({
  holder: "",
  ref: secret(),
  state: "",
  box: "",
  at: 0,
});

export async function create(body: Body) {
  const { id, proofHash } = link(body);
  const { seats, days } = body;
  if (
    typeof seats !== "number" ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > MAX_SEATS ||
    typeof days !== "number" ||
    !ROOM_DAYS.includes(days)
  )
    throw new RequestError(invalid);
  const ownerKey = secret();
  const room: Room = {
    card: text(body.card, /^[\w-]{40,3200}$/),
    vpa: text(body.vpa, /^[\w-]{40,400}$/),
    seats: Array.from({ length: seats }, empty),
    expires: Date.now() + days * DAY,
    closed: false,
    ownerHash: hash(ownerKey),
    proofHash,
  };
  if (!(await write(id, room)))
    throw new RequestError("Please create a new room.", 409);
  return { ownerKey, expires: room.expires, serverTime: Date.now() };
}

export const actions = [
  "view",
  "take",
  "leave",
  "paid",
  "manage",
  "settle",
  "free",
  "close",
] as const;
export type Action = (typeof actions)[number];
type Step = { result: unknown; next?: Room };

/** One action on the current room. Pure, so it can run again after a clash. */
function step(action: Action, body: Body, room: Room): Step {
  const { seats, expires } = room;
  const change = (index: number, seat: StoredSeat): Room => ({
    ...room,
    seats: seats.map((s, i) => (i === index ? seat : s)),
  });
  const pick = () => {
    const { seat } = body;
    if (typeof seat !== "number" || !(seat in seats))
      throw new RequestError(invalid);
    return seat;
  };
  const ended = expires <= Date.now();
  const over = new RequestError("This room has ended.", 410);

  if (
    action === "manage" ||
    action === "settle" ||
    action === "free" ||
    action === "close"
  ) {
    if (
      typeof body.ownerKey !== "string" ||
      hash(body.ownerKey) !== room.ownerHash
    )
      throw new RequestError("Only the creator can manage this room.", 403);
    if (action === "manage")
      return {
        result: {
          expires,
          serverTime: Date.now(),
          seats: seats.map(({ holder, ref, state, box, at }): Seat => ({
            taken: !!holder,
            ref,
            state,
            box,
            at,
          })),
        },
      };
    if (action === "close")
      return {
        result: { closed: true },
        next: { ...room, closed: true, card: "", vpa: "", seats: [] },
      };
    const index = pick();
    const seat = seats[index];
    // Decide only on what the creator saw, not on what just replaced it.
    if (seat.ref !== body.ref)
      throw new RequestError("This name just changed. Check it again.", 409);
    if (action === "free")
      return { result: { freed: true }, next: change(index, empty()) };
    let state = text(body.state, /^(received|missing)$/) as Seat["state"];
    // Money can also arrive as cash, with no claim. Undoing that clears it.
    if (state === "missing" && !seat.at) state = "";
    return { result: { state }, next: change(index, { ...seat, state }) };
  }

  const holder = hash(text(body.key, /^[\w-]{22}$/));
  const index = seats.findIndex((s) => s.holder === holder);
  const mine = seats[index];

  if (action === "view") {
    if (ended && !mine) throw over;
    const result: RoomView = {
      card: room.card,
      taken: seats.map((s) => !!(s.holder || s.state)),
      expires,
      serverTime: Date.now(),
      mine: mine ? { seat: index, state: mine.state, vpa: room.vpa } : null,
    };
    return { result };
  }
  if (action === "take") {
    const wanted = pick();
    if (mine) {
      if (index === wanted) return { result: { vpa: room.vpa } };
      throw new RequestError("This device already has another name.", 409);
    }
    if (ended) throw over;
    if (seats[wanted].holder || seats[wanted].state)
      throw new RequestError(
        "Someone already took this name. If it is yours, ask the creator to free it.",
        409,
      );
    return {
      result: { vpa: room.vpa },
      next: change(wanted, { ...empty(), holder }),
    };
  }
  if (action === "leave") {
    // Also the answer to a repeated request.
    if (!mine) return { result: { left: true } };
    if (mine.state)
      throw new RequestError(
        "You already said you paid. Ask the creator to free this name.",
        409,
      );
    return { result: { left: true }, next: change(index, empty()) };
  }
  // paid
  if (!mine) throw new RequestError("Choose your name first.", 403);
  const box = text(body.box, /^([\w-]{56})?$/);
  if (
    mine.state === "received" ||
    (mine.state === "waiting" && mine.box === box)
  )
    return { result: { state: mine.state } };
  const state = "waiting" as const;
  return {
    result: { state },
    next: change(index, { holder, ref: secret(), state, box, at: Date.now() }),
  };
}

export async function access(action: Action, body: Body) {
  const { id, proofHash } = link(body);
  for (let retry = 0; retry < TRIES; retry++) {
    if (retry) await pause(retry);
    const entry = await load<Room>(place(id));
    if (!entry || entry.data.proofHash !== proofHash)
      throw new RequestError("This room is no longer available.", 410);
    if (entry.data.closed)
      throw new RequestError("The creator closed this room.", 410);
    if (entry.data.expires + CLAIM_GRACE <= Date.now())
      throw new RequestError("This room has ended.", 410);
    const { result, next } = step(action, body, entry.data);
    if (!next || (await write(id, next, entry.etag))) return result;
  }
  throw new RequestError("The room is busy. Try again.", 409);
}
