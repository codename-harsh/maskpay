// What the browser and the server both know about a split room. As with passes,
// "I paid" is a claim. Only the creator, checking their bank, can settle it.
import { safeLabel } from "./upi-parser";

export const MAX_SEATS = 20;
export const ROOM_DAYS = [1, 3, 7];

/** "" until the friend says they paid. */
export type SeatState = "" | "waiting" | "received" | "missing";
/** One name as the creator sees it. */
export type Seat = {
  taken: boolean;
  /** Changes on every update, so a decision applies to what was on screen. */
  ref: string;
  state: SeatState;
  /** The encrypted UTR, or "" when the friend did not add one. */
  box: string;
  at: number;
};
/** What a friend gets. Other people's payment states are left out. */
export type RoomView = {
  card: string;
  taken: boolean[];
  expires: number;
  serverTime: number;
  mine: { seat: number; state: SeatState; vpa: string } | null;
};

/** One name per line, or separated by commas. */
export function readNames(text: string) {
  const names = text
    .split(/[\n,]/)
    .map((n) => n.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const unique = new Set(names.map((n) => n.toLocaleLowerCase()));
  const issue = !names.length
    ? "Add at least one name."
    : names.length > MAX_SEATS
      ? `Add up to ${MAX_SEATS} names.`
      : names.some((n) => !safeLabel(n, 24))
        ? "Use names of up to 24 characters."
        : unique.size < names.length
          ? "Two names are the same. Add an initial to tell them apart."
          : "";
  return { names, issue };
}
