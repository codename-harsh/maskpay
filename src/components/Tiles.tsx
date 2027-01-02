import type { CSSProperties } from "react";
import type { SeatState } from "@/lib/room";

/** Payment states as board tiles. The text next to it says the same. */
export default function Tiles({
  states,
  open = false,
}: {
  states: SeatState[];
  /** Keeps turning claimed tiles until the receiver has checked. */
  open?: boolean;
}) {
  return (
    <span className={open ? "tiles open" : "tiles"} aria-hidden>
      {states.map((state, i) => (
        <i
          key={i}
          data-state={state}
          style={{ "--place": i } as CSSProperties}
        />
      ))}
    </span>
  );
}
/** One payment, drawn as a short row. */
export const PaymentTiles = ({ state }: { state: SeatState }) =>
  state ? <Tiles open states={Array(6).fill(state)} /> : null;
