import { useState, type CSSProperties } from "react";
import { timer, usePassStatus } from "./usePassStatus";
import { QRCodeSVG } from "qrcode.react";
import {
  Ban,
  Clock3,
  Download,
  RotateCw,
  Activity,
  LockKeyhole,
  Share2,
  Volume2,
} from "lucide-react";
import { poster } from "@/lib/browser";
import {
  masked,
  validVpa,
  rupees,
  validAmount,
  type Settings,
} from "@/lib/upi-parser";
import { passUrl, type ManagedPass } from "@/lib/pass-client";
import { blocks } from "@/lib/pixels";
import Claims from "./Claims";
import CopyIcon from "./CopyIcon";

export type Result = { pass: ManagedPass } | { direct: string };

type Props = {
  draft: Settings;
  direct: boolean;
  result: Result | null;
  busy: boolean;
  revoked: boolean;
  manage: (action: "rotate" | "revoke") => void;
};
const COVER = 71;
const cover = blocks("########@UPI", COVER);
const tiles = Array.from({ length: 196 }, (_, i) => {
  const x = i % 14,
    y = Math.floor(i / 14);
  return { x: x * 5.1 + 0.1, y: y * 5.1 + 0.1, diagonal: x + y };
});
/** Covers a new code, then turns away tile by tile. See motion.css. */
const Uncover = () => (
  <svg className="uncover" viewBox="0 0 71.3 71.3" aria-hidden>
    {tiles.map(({ x, y, diagonal }, i) => (
      <rect
        key={i}
        x={x - 0.1}
        y={y - 0.1}
        width="5.3"
        height="5.3"
        style={{ "--diagonal": diagonal } as CSSProperties}
      />
    ))}
  </svg>
);
/** The board before a code exists: blank tiles and a covered ID. */
function Blank({ off = false, busy = false }) {
  return (
    <svg
      className="blank"
      viewBox="0 0 71 85"
      aria-hidden
      data-off={off}
      data-busy={busy}
    >
      {tiles.map(({ x, y, diagonal }, i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width="4.7"
          height="4.7"
          rx=".5"
          className="tile"
          style={
            off
              ? { animationDelay: ((i * 37) % 196) * 2 + "ms" }
              : ({ "--diagonal": diagonal } as CSSProperties)
          }
        />
      ))}
      {!off &&
        Array.from(cover, (on, i) =>
          on ? (
            <rect
              key={"c" + i}
              x={(i % COVER) + 0.04}
              y={Math.floor(i / COVER) + 76.5}
              width=".92"
              height=".92"
              className={on === 2 ? "covered" : "letter"}
            />
          ) : null,
        )}
    </svg>
  );
}
export default function Output({
  draft,
  direct,
  result,
  busy,
  revoked,
  manage,
}: Props) {
  const pass = result && "pass" in result ? result.pass : null;
  const { alias, amount, note } = pass ?? draft;
  const value = pass
    ? passUrl(pass)
    : result && "direct" in result
      ? result.direct
      : "";
  const id =
    pass?.masked ||
    (validVpa(draft.vpa)
      ? direct
        ? draft.vpa
        : masked(draft.vpa)
      : "••••••@bank");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<"revoke" | "rotate" | null>(null);
  const status = usePassStatus(revoked ? null : pass);
  const inactive = revoked ? "This pass is switched off." : status.reason;
  const limit = pass ? status.limit : draft.limit;
  const label = revoked
    ? "Switched off"
    : status.locked
      ? "Locked"
      : status.expired
        ? "Expired"
        : status.exhausted
          ? "Limit reached"
          : inactive
            ? "Closed"
            : !value
              ? "Draft"
              : direct
                ? "Direct"
                : status.sync === "checking"
                  ? "Syncing"
                  : status.sync === "live"
                    ? "Live"
                    : "Reconnecting";
  async function action(name: string) {
    setMessage("");
    try {
      if (name === "download")
        await poster(value, alias, amount, pass?.expires, note);
      if (name === "copy") {
        await navigator.clipboard.writeText(value);
        setMessage("Copied to clipboard.");
      }
      if (name === "share")
        await navigator.share({ title: "MaskPay", url: value });
      if (name === "read") {
        speechSynthesis.cancel();
        speechSynthesis.speak(
          new SpeechSynthesisUtterance(
            "Payment request for " +
              alias +
              ". " +
              (amount ? amount + " rupees." : "Open amount."),
          ),
        );
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMessage(
        name === "copy"
          ? value
          : "This action isn’t available in your browser.",
      );
    }
  }
  return (
    <aside
      className="output"
      data-state={label}
      data-busy={busy}
      id="output"
      aria-label="Pass preview"
    >
      <div className="preview-head">
        <h2>{value ? "Your QR" : "Preview"}</h2>
        <span className="pass-status" role="status">
          {label}
        </span>
      </div>
      <div className="ticket" data-on={!!value && !inactive}>
        {value && !inactive ? (
          <>
            <QRCodeSVG
              className="real-qr"
              value={value}
              marginSize={4}
              level="M"
              fgColor="#14120f"
              bgColor="#efe6d5"
              size={320}
              title="Payment QR"
            />
            <Uncover key={value} />
          </>
        ) : (
          <Blank off={!!inactive} busy={busy && !inactive} />
        )}
        {inactive && (
          <p className="off-note">
            <Ban aria-hidden /> {inactive}
          </p>
        )}
      </div>
      <div className="ticket-lines">
        <div>
          <b>{alias || "Your display name"}</b>
          <span className="id">{id}</span>
        </div>
        <strong className="ticket-amount">
          {rupees(validAmount(amount) ? amount : "")}
        </strong>
      </div>
      {note && <div className="ticket-note">{note}</div>}
      {!direct && !revoked && (
        <div className="usage">
          <div>
            <span>
              <Clock3 size={15} />
              {pass ? "Time left" : "Lifetime"}
            </span>
            <b role="timer">
              {!pass
                ? timer(draft.minutes * 60)
                : inactive
                  ? "00:00"
                  : timer(status.seconds)}
            </b>
            <progress
              aria-label="Time remaining"
              max={(pass?.minutes ?? draft.minutes) * 60}
              value={
                pass ? (inactive ? 0 : status.seconds) : draft.minutes * 60
              }
            />
          </div>
          <div>
            <span>
              <Activity size={15} />
              {pass ? "Uses" : "Use limit"}
            </span>
            <b data-testid="uses">
              {pass ? (
                <>
                  <span className="roll" key={status.uses}>
                    {status.uses}
                  </span>
                  {" / " + (limit || "∞")}
                </>
              ) : (
                limit || "Unlimited"
              )}
            </b>
            {limit ? (
              <progress
                aria-label="Uses"
                value={pass ? status.uses : limit}
                max={limit}
              />
            ) : (
              <i className="unlimited" />
            )}
          </div>
        </div>
      )}
      {pass?.pin && !inactive && (
        <p className="pin-note">
          <LockKeyhole aria-hidden />
          <span>
            Code <b data-testid="pin">{pass.pin}</b>
          </span>
          Send it separately from the QR.
        </p>
      )}
      {value && !inactive && (
        <p className="tracking">
          {direct
            ? "Your UPI ID is visible in this QR."
            : "A use means someone continued to pay. Check your bank app for the money."}
        </p>
      )}
      {pass && !revoked && <Claims pass={pass} claims={status.claims} />}
      {status.sync === "retrying" && (
        <p role="status">Live status unavailable. Retrying…</p>
      )}
      {value && !inactive && (
        <>
          <div className="output-buttons">
            <button className="btn" onClick={() => action("download")}>
              <Download size={17} /> Save PNG
            </button>
            <button className="btn light" onClick={() => action("copy")}>
              <CopyIcon done={message.startsWith("Copied")} /> Copy{" "}
              {pass ? "link" : "UPI link"}
            </button>
          </div>
          <div className="tools">
            {"speechSynthesis" in window && (
              <button onClick={() => action("read")}>
                <Volume2 />
                Read aloud
              </button>
            )}
            {pass && typeof navigator.share === "function" && (
              <button onClick={() => action("share")}>
                <Share2 />
                Share
              </button>
            )}
            {pass && (
              <>
                <button disabled={busy} onClick={() => setConfirm("rotate")}>
                  <RotateCw />
                  Replace
                </button>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => setConfirm("revoke")}
                >
                  <Ban />
                  Switch off
                </button>
              </>
            )}
          </div>
          {confirm && (
            <div className="confirmation">
              <p>
                {confirm === "rotate"
                  ? "Replace this QR and restart the timer?"
                  : "Switch this QR off?"}{" "}
                The old link will stop working.
                {status.claims.length > 0 &&
                  " The payment claims listed here will be removed."}
              </p>
              <button disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() => {
                  manage(confirm);
                  setConfirm(null);
                }}
              >
                {confirm === "rotate"
                  ? "Yes, replace it"
                  : "Yes, switch it off"}
              </button>
            </div>
          )}
          <div role="status" className="notice">
            {message}
          </div>
        </>
      )}
    </aside>
  );
}
