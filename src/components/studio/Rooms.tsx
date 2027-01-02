import { useRef, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ArrowRight, MessageSquareText } from "lucide-react";
import { ApiError } from "@/lib/browser";
import { readNames, ROOM_DAYS, type SeatState } from "@/lib/room";
import {
  createRoom,
  manageRoom,
  readRooms,
  readSeats,
  roomsKey,
  roomUrl,
  sameAmount,
  shares,
  type ManagedRoom,
  type OpenSeat,
} from "@/lib/room-client";
import { rupees, validAmount, validate } from "@/lib/upi-parser";
import { usePoll } from "@/lib/usePoll";
import Tiles from "@/components/Tiles";
import { remember, seen } from "./Claims";
import CopyIcon from "./CopyIcon";

export type RoomDraft = {
  vpa: string;
  alias: string;
  note: string;
  amount: string;
};
const clean = (amount: string) => amount.trim().replaceAll(",", "");
const message = (reason: unknown) =>
  reason instanceof Error ? reason.message : "Please try again.";
const ends = (room: ManagedRoom) =>
  new Date(room.until).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** The list, the form and the open room. `start` opens the form at once. */
export default function Rooms({
  start,
  draft,
  changed,
}: {
  start: boolean;
  draft: RoomDraft;
  changed: () => void;
}) {
  const [rooms, setRooms] = useState(readRooms);
  const [view, setView] = useState<ManagedRoom | "new" | null>(
    start || !rooms.length ? "new" : null,
  );
  const [notice, setNotice] = useState("");

  function store(next: ManagedRoom[]) {
    setRooms(next);
    try {
      localStorage.setItem(roomsKey, JSON.stringify(next));
      setNotice("");
    } catch {
      setNotice(
        "Couldn’t save this room in your browser. Keep it open to manage it.",
      );
    }
    changed();
  }
  if (view === "new")
    return (
      <>
        {rooms.length > 0 && <Back go={() => setView(null)} />}
        <RoomForm
          draft={draft}
          done={(room) => {
            store([room, ...readRooms()]);
            setView(room);
          }}
        />
      </>
    );
  if (view)
    return (
      <>
        <Back go={() => setView(null)} />
        {notice && (
          <p role="alert" className="error">
            {notice}
          </p>
        )}
        <Board
          key={view.id}
          room={view}
          closed={() => {
            store(readRooms().filter((r) => r.id !== view.id));
            setView(null);
            setNotice("Room closed. The link no longer works.");
          }}
        />
      </>
    );
  return (
    <>
      <p>Open a room to check payments, or start a new one.</p>
      <div role="status" className="notice">
        {notice}
      </div>
      {rooms.map((room) => (
        <div className="row" key={room.id}>
          <button
            onClick={() => {
              setNotice("");
              setView(room);
            }}
          >
            <b>{room.note || room.alias}</b>
            <span className="recent-stats">
              {room.names.length} {room.names.length === 1 ? "name" : "names"} ·{" "}
              {rupees(shares(room.amounts, []).total)} · ends {ends(room)}
            </span>
          </button>
          <ArrowRight size={17} />
        </div>
      ))}
      <button className="btn" onClick={() => setView("new")}>
        New split room
      </button>
    </>
  );
}
const Back = ({ go }: { go: () => void }) => (
  <div className="tools">
    <button onClick={go}>
      <ArrowLeft /> All rooms
    </button>
  </div>
);

function RoomForm({
  draft,
  done,
}: {
  draft: RoomDraft;
  done: (room: ManagedRoom) => void;
}) {
  const [fields, setFields] = useState(draft);
  const [list, setList] = useState("");
  const [own, setOwn] = useState(false);
  // Amounts typed for one person, by name, so editing the list keeps them.
  const [custom, setCustom] = useState(() => new Map<string, string>());
  const [days, setDays] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { names, issue } = readNames(list);
  const amounts = names.map((name) =>
    clean((own ? custom.get(name) : undefined) ?? fields.amount),
  );
  const ready = amounts.length > 0 && amounts.every(validAmount);
  const set = (next: Partial<RoomDraft>) =>
    setFields((all) => ({ ...all, ...next }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const details = {
      vpa: fields.vpa.trim(),
      alias: fields.alias.trim(),
      note: fields.note.trim(),
    };
    const problem =
      validate({ ...details, amount: "", minutes: 1, limit: 0 }) ||
      issue ||
      (ready
        ? ""
        : "Enter an amount above zero for everyone, with up to two decimals.");
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      done(await createRoom(details, names, amounts, days));
    } catch (reason) {
      setError(message(reason));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} autoComplete="off">
      <fieldset className="stack" disabled={busy}>
        <p>
          One link for the group. Each friend picks a name, pays you and tells
          you. You check your bank and confirm.
        </p>
        <div className="pair">
          <label>
            Your UPI ID
            <input
              value={fields.vpa}
              autoCapitalize="none"
              spellCheck="false"
              placeholder="name@bank"
              onChange={(e) => set({ vpa: e.target.value })}
            />
          </label>
          <label>
            Your display name
            <input
              value={fields.alias}
              maxLength={40}
              onChange={(e) => set({ alias: e.target.value })}
            />
          </label>
        </div>
        <div className="pair">
          <label>
            What is it for?
            <input
              value={fields.note}
              maxLength={80}
              placeholder="Dinner on Friday"
              onChange={(e) => set({ note: e.target.value })}
            />
          </label>
          <label>
            Each person pays (₹)
            <input
              inputMode="decimal"
              value={fields.amount}
              placeholder="600"
              onChange={(e) => set({ amount: e.target.value })}
            />
          </label>
        </div>
        <label>
          Friends who owe you
          <textarea
            rows={4}
            value={list}
            placeholder={"Aman\nRiya\nZoya"}
            aria-describedby="names-hint"
            onChange={(e) => setList(e.target.value)}
          />
        </label>
        <p className="guidance" id="names-hint">
          One name per line, up to 20. Leave yourself out. Everyone with the
          link sees these names and amounts.
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={own}
            onChange={(e) => setOwn(e.target.checked)}
          />
          <span>Different amounts for some people</span>
        </label>
        {own && names.length > 0 && !issue && (
          <div className="shares">
            {names.map((name) => (
              <label key={name}>
                {name}
                <input
                  aria-label={"Amount for " + name}
                  inputMode="decimal"
                  value={custom.get(name) ?? fields.amount}
                  onChange={(e) =>
                    setCustom((all) => new Map(all).set(name, e.target.value))
                  }
                />
              </label>
            ))}
          </div>
        )}
        <div>
          Room stays open for
          <div className="segments">
            {ROOM_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === days}
                onClick={() => setDays(d)}
              >
                {d} {d === 1 ? "day" : "days"}
              </button>
            ))}
          </div>
        </div>
        {ready && !issue && (
          <div className="split-summary">
            <strong>{rupees(shares(amounts, []).total)} to collect</strong>
          </div>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="btn">
          {busy ? "Creating…" : "Create split room"}
        </button>
      </fieldset>
    </form>
  );
}

const labels: Record<SeatState, string> = {
  "": "Has not said anything yet",
  waiting: "Says they paid. Not checked yet",
  received: "You confirmed this",
  missing: "You could not find this",
};
function Board({ room, closed }: { room: ManagedRoom; closed: () => void }) {
  const [seats, setSeats] = useState<OpenSeat[] | null>(null);
  const [past, setPast] = useState(seen);
  const [offline, setOffline] = useState(false);
  const [gone, setGone] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<number | "close" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const link = roomUrl(room);
  // Counts changes made here, to drop a reply from before one.
  const changes = useRef(0);

  const refresh = usePoll(async (patience) => {
    const before = changes.current;
    try {
      const next = await readSeats(room, patience);
      if (changes.current !== before) return true;
      setSeats(next);
      setOffline(false);
      return true;
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        [403, 404, 410].includes(reason.status)
      ) {
        setGone(reason.message);
        return false;
      }
      setOffline(true);
      throw reason;
    }
  }, 6000);

  async function act(run: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setAsking(null);
    changes.current++;
    try {
      await run();
      // It worked. If only this reply is lost, the next check catches up.
      const next = await readSeats(room).catch(() => null);
      if (next) setSeats(next);
    } catch (reason) {
      setError(message(reason));
    } finally {
      changes.current++;
      setBusy(false);
      refresh();
    }
  }
  const settle = (seat: number, state: "received" | "missing") =>
    act(async () => {
      const { ref, utr } = seats![seat];
      await manageRoom(room, "settle", { seat, ref, state });
      if (utr) {
        remember(utr, ref, state);
        setPast(seen());
      }
    });
  async function copy(text: string, done: string) {
    setError("");
    try {
      await navigator.clipboard.writeText(text);
      setNotice(done);
    } catch {
      setNotice(text);
    }
  }
  async function close() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await manageRoom(room, "close");
      closed();
    } catch (reason) {
      // A lost reply may have closed it already.
      if (reason instanceof ApiError && reason.status === 410) closed();
      else {
        setError(message(reason));
        setBusy(false);
      }
    }
  }
  const sum =
    seats &&
    shares(
      room.amounts,
      seats.map((s) => s.state),
    );
  const owing = seats
    ? room.names.filter((_, i) => ["", "missing"].includes(seats[i]?.state))
    : [];
  function reminder() {
    const equal = sameAmount(room.amounts);
    const people = room.names
      .map((name, i) => ({ name, amount: rupees(room.amounts[i]) }))
      .filter(({ name }) => owing.includes(name))
      .map(({ name, amount }) => (equal ? name : `${name} (${amount})`))
      .join(", ");
    return (
      `Reminder${room.note ? " for " + room.note : ""}: ${people}` +
      `${equal ? " · " + rupees(equal) + " each" : ""}\n${link}`
    );
  }
  return (
    <div className="stack room-board">
      <div className="split-summary">
        <strong>{room.note || room.alias}</strong>
        <p>
          {sum
            ? `You confirmed ${rupees(sum.received)} of ${rupees(sum.total)} · ${sum.settled} of ${room.names.length}`
            : "Loading…"}
        </p>
        {!gone && (
          <Tiles states={room.names.map((_, i) => seats?.[i]?.state ?? "")} />
        )}
      </div>
      {gone ? (
        <>
          <p role="alert" className="error">
            {gone}
          </p>
          <button className="btn light" onClick={closed}>
            Remove from this list
          </button>
        </>
      ) : (
        <>
          <div className="output-buttons">
            <button
              className="btn"
              onClick={() => copy(link, "Link copied. Send it to the group.")}
            >
              <CopyIcon done={notice.startsWith("Link copied")} /> Copy link
            </button>
            <button
              className="btn light"
              disabled={!owing.length}
              onClick={() =>
                copy(reminder(), "Reminder copied. Paste it in your chat.")
              }
            >
              <MessageSquareText size={17} /> Copy reminder
            </button>
          </div>
          <div role="status" className="notice room-notice">
            {notice}
          </div>
          <details>
            <summary>Show QR</summary>
            <QRCodeSVG
              value={link}
              size={240}
              marginSize={4}
              bgColor="#efe6d5"
              fgColor="#14120f"
              title="Split room QR"
            />
          </details>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {offline && <p role="status">Live status unavailable. Retrying…</p>}
          <section className="claims" aria-label="Who paid">
            <h3>Who paid</h3>
            <p>
              Find each payment in your bank or UPI app before you confirm.
              MaskPay cannot see it.
            </p>
            <ul>
              {seats?.map((seat, i) => {
                const { state, taken, utr, ref } = seat;
                const repeat =
                  !!utr &&
                  (past.some((s) => s.utr === utr && s.ref !== ref) ||
                    seats.some((s, j) => j !== i && s.utr === utr));
                return (
                  <li key={i} data-state={state} aria-label={room.names[i]}>
                    <div>
                      <b>{room.names[i]}</b>
                      <b>{rupees(room.amounts[i])}</b>
                    </div>
                    <span>
                      {!state && !taken
                        ? "Has not opened a name"
                        : labels[state]}
                      {state === "waiting" &&
                        " · " +
                          new Date(seat.at).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                    </span>
                    {utr && <p className="utr">{utr}</p>}
                    {seat.box && !utr && <p>Unreadable UTR</p>}
                    {repeat && (
                      <p className="repeat">
                        This UTR was sent more than once. One payment has one
                        UTR.
                      </p>
                    )}
                    {asking === i ? (
                      <div className="confirmation">
                        <p>
                          Free this name? The phone that has it loses access,
                          and what it sent is removed.
                        </p>
                        <button onClick={() => setAsking(null)}>Cancel</button>
                        <button
                          className="danger"
                          disabled={busy}
                          onClick={() =>
                            act(() =>
                              manageRoom(room, "free", { seat: i, ref }),
                            )
                          }
                        >
                          Yes, free it
                        </button>
                      </div>
                    ) : (
                      <div className="decide">
                        {state !== "received" && (
                          <button
                            disabled={busy}
                            onClick={() => settle(i, "received")}
                          >
                            {state ? "Money received" : "Paid another way"}
                          </button>
                        )}
                        {(state === "waiting" || state === "received") && (
                          <button
                            disabled={busy}
                            onClick={() => settle(i, "missing")}
                          >
                            {seat.at ? "Not found" : "Undo"}
                          </button>
                        )}
                        {taken && state !== "received" && (
                          <button disabled={busy} onClick={() => setAsking(i)}>
                            Free name
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <p className="guidance">
            Ends {ends(room)}. You can’t open this list after that.
          </p>
          {asking === "close" ? (
            <div className="confirmation">
              <p>Close this room? The link stops and this list is deleted.</p>
              <button onClick={() => setAsking(null)}>Cancel</button>
              <button className="danger" disabled={busy} onClick={close}>
                Yes, close it
              </button>
            </div>
          ) : (
            <div className="tools">
              <button
                className="danger"
                disabled={busy}
                onClick={() => setAsking("close")}
              >
                Close room
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
