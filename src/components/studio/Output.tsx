import Burn from "../Burn";
import { useState } from "react";
import { timer, usePassStatus } from "./usePassStatus";
import Flux from "../landing/Flux";
import { QRCodeSVG } from "qrcode.react";
import {
  Ban,
  Clock3,
  Copy,
  Download,
  RotateCw,
  ScanLine,
  Activity,
  ShieldCheck,
  Link2,
  Share2,
  Volume2,
} from "lucide-react";
import { poster } from "@/lib/browser";
import {
  masked,
  validVpa,
  rupees,
  validAmount,
  type ManagedPass,
  type Settings,
} from "@/lib/upi-parser";
import { Mark } from "../Brand";

export type Result = { pass: ManagedPass } | { direct: string };

type Props = {
  draft: Settings;
  direct: boolean;
  result: Result | null;
  busy: boolean;
  revoked: boolean;
  manage: (action: "rotate" | "revoke") => void;
};
// A decorative, deliberately incomplete matrix. No payment data before creation.
function Placeholder() {
  return (
    <div className="matrix" aria-hidden>
      <svg viewBox="0 0 25 25" fill="currentColor">
        {Array.from({ length: 625 }, (_, i) => {
          const x = i % 25,
            y = Math.floor(i / 25);
          if (
            (x >= 7 && x <= 17 && y >= 7 && y <= 17) ||
            ((x < 7 || x > 17) && y < 7) ||
            (x < 7 && y > 17) ||
            Math.sin(i * 52.432) < 0.13
          )
            return null;
          return (
            <rect
              key={i}
              x={x + 0.08}
              y={y + 0.08}
              width=".84"
              height=".84"
              rx=".2"
            />
          );
        })}
        {[
          [0, 0],
          [19, 0],
          [0, 19],
        ].map(([x, y]) => (
          <g key={x + "-" + y}>
            <rect
              x={x + 0.6}
              y={y + 0.6}
              width="4.8"
              height="4.8"
              rx=".8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.15"
            />
            <rect x={x + 1.8} y={y + 1.8} width="2.4" height="2.4" rx=".4" />
          </g>
        ))}
      </svg>
      <Mark />
      <i />
    </div>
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
    ? location.origin + "/pay/" + pass.token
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
  const [burning, setBurning] = useState(revoked);
  const [confirm, setConfirm] = useState<"revoke" | "rotate" | null>(null);
  const status = usePassStatus(revoked ? null : pass);
  const inactive = revoked ? "Pass revoked" : status.reason;
  const limit = pass ? status.limit : draft.limit;
  const label = revoked
    ? "Revoked"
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
        await poster(value, alias, amount, pass?.expires, id);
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
      id="output"
      aria-label="Pass preview"
    >
      <div className="preview-head">
        <span>
          <ScanLine size={18} />
          Pass preview
        </span>
        <span className="pass-status" role="status">
          <i />
          {label}
        </span>
      </div>
      <div className="vault-bay" data-empty={!value}>
        <div className="safe-door" />
        {!value && <Flux hero />}
        <div
          className="ticket"
          onPointerMove={(e) => {
            if (
              value ||
              e.pointerType !== "mouse" ||
              innerWidth <= 860 ||
              document.documentElement.hasAttribute("data-paused")
            )
              return;
            const box = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - box.left) / box.width,
              y = (e.clientY - box.top) / box.height;
            const style = e.currentTarget.style;
            style.setProperty("--shine", 100 * x + "%");
            style.setProperty("--rx", (0.5 - y) * 5 + "deg");
            style.setProperty("--ry", (x - 0.5) * 6 + "deg");
          }}
          onPointerLeave={(e) => {
            e.currentTarget.style.removeProperty("--rx");
            e.currentTarget.style.removeProperty("--ry");
          }}
        >
          <div className="ticket-head">
            <span>
              <Mark />
              MaskPay
            </span>
            {direct ? <Link2 size={19} /> : <ShieldCheck size={20} />}
          </div>
          <div className="pass-screen">
            <Burn active={burning} onDone={() => setBurning(false)} />
            {value && !inactive ? (
              <>
                <QRCodeSVG
                  className="real-qr"
                  value={value}
                  marginSize={4}
                  level="M"
                  fgColor="#11100f"
                  size={240}
                  title="Payment QR"
                />
              </>
            ) : (
              <div className="draft-qr">
                {inactive ? (
                  burning ? null : (
                    <>
                      <Ban />
                      {inactive}
                    </>
                  )
                ) : (
                  <Placeholder />
                )}
              </div>
            )}
          </div>
          <div className="ticket-name">
            {alias || (direct ? "Direct UPI" : "Masked pass")}
          </div>
          <div className="id">{id}</div>
        </div>
      </div>
      <strong className="ticket-amount">
        {rupees(validAmount(amount) ? amount : "")}
      </strong>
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
              {pass
                ? status.uses + " / " + (limit || "∞")
                : limit || "Unlimited"}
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
      {value && !inactive && (
        <p className="tracking">
          {direct
            ? "Your UPI ID is visible in this QR."
            : "Uses count UPI link requests. Check your bank app for payments."}
        </p>
      )}
      {!value && (
        <p>
          {direct
            ? "Direct UPI includes your full ID."
            : "Your scannable QR will appear here."}
        </p>
      )}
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
              <Copy size={17} /> Copy {pass ? "link" : "UPI URI"}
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
                  Revoke
                </button>
              </>
            )}
          </div>
          {confirm && (
            <div className="confirmation">
              <p>
                {confirm === "rotate"
                  ? "Replace this QR and restart the timer?"
                  : "Revoke this QR?"}{" "}
                The old link will stop working.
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
                Confirm {confirm}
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
