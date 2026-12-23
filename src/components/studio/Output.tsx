import Burn from "../Burn";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Ban,
  Clock3,
  Copy,
  Download,
  RotateCw,
  Scan,
  ShieldCheck,
  Volume2,
  Link2,
  Share2,
} from "lucide-react";
import { poster, request } from "@/lib/browser";
import {
  masked,
  validVpa,
  rupees,
  validAmount,
  type PublicPass,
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
function timer(seconds: number) {
  const parts = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  return parts
    .slice(seconds >= 3600 ? 0 : 1)
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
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
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState("");
  const [syncFailed, setSyncFailed] = useState(false);
  const [unavailable, setUnavailable] = useState("");
  const [sound, setSound] = useState(false);
  const [burning, setBurning] = useState(revoked);
  const [uses, setUses] = useState(pass?.uses || 0);
  const [confirm, setConfirm] = useState<"revoke" | "rotate" | null>(null);
  const seconds = pass
    ? Math.max(0, Math.ceil((pass.expires - now) / 1000))
    : 0;
  const inactive = revoked
    ? "Pass revoked"
    : unavailable ||
      (pass && pass.limit && uses >= pass.limit
        ? "This pass has reached its use limit."
        : "") ||
      (pass && seconds === 0 ? "This pass has expired." : "");
  useEffect(() => {
    if (!pass || inactive) return;
    let cancelled = false;
    async function refresh() {
      if (document.hidden || !pass) return;
      try {
        const status = await request<Pick<PublicPass, "uses">>("/api/events", {
          token: pass.token,
          ownerKey: pass.ownerKey,
        });
        if (!cancelled && sound && status.uses > uses)
          speechSynthesis.speak(
            new SpeechSynthesisUtterance(
              "MaskPay. UPI link requested for " +
                pass.alias +
                ". Check your bank for payment.",
            ),
          );
        if (!cancelled) {
          setSyncFailed(false);
          setUses(status.uses);
        }
      } catch (error) {
        if (!cancelled) setSyncFailed(true);
        if (
          !cancelled &&
          error instanceof Error &&
          /expired|revoked|limit|no longer/.test(error.message)
        )
          setUnavailable(error.message);
      }
    }
    void refresh();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const sync = setInterval(refresh, sound ? 12000 : 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearInterval(clock);
      clearInterval(sync);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pass, inactive, sound, uses]);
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
      if (name === "speak") {
        if (pass) setSound(!sound);
        speechSynthesis.cancel();
        speechSynthesis.speak(
          new SpeechSynthesisUtterance(
            (pass ? (sound ? "Soundbox off. " : "Soundbox on. ") : "") +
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
    <aside className="output" id="output" aria-label="Pass preview">
      <div className="pass-status eyebrow">
        {direct ? <Link2 size={16} /> : <ShieldCheck size={17} />}
        {inactive
          ? revoked
            ? "Status · Revoked"
            : "Unavailable"
          : value
            ? direct
              ? "Direct UPI"
              : "Masked pass"
            : "Pass preview"}
      </div>
      <div
        className="ticket"
        onPointerMove={(e) => {
          if (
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
        <b>{alias || "Display name"}</b>
        <div className="id">{id}</div>
        <div className="pass-screen">
          <Burn active={burning} onDone={() => setBurning(false)} />
          {value && !inactive ? (
            <>
              <i className="sweep" />
              <QRCodeSVG
                className="real-qr"
                value={value}
                marginSize={4}
                level="M"
                fgColor="#151327"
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
                <>
                  <Mark />
                  <Scan size={100} strokeWidth={0.65} />
                  <span>Your QR will appear here</span>
                </>
              )}
            </div>
          )}
        </div>
        <strong>{rupees(validAmount(amount) ? amount : "")}</strong>
        {note && <div className="note">{note}</div>}
        {pass && !inactive && (
          <div className="usage">
            <span>
              <Clock3 size={15} /> {timer(seconds)}
            </span>
            <span>
              {uses}
              {pass.limit ? " / " + pass.limit : ""} uses
            </span>
          </div>
        )}
      </div>
      {!inactive && (
        <p>
          {value
            ? direct
              ? "Scan with a UPI app. This QR contains your full ID."
              : "Scan with a phone camera to open the pass."
            : direct
              ? "Direct codes have no expiry or use limit."
              : "A masked pass keeps your full UPI ID out of the QR image and shared URL."}
        </p>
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
            {pass && typeof navigator.share === "function" && (
              <button onClick={() => action("share")}>
                <Share2 />
                Share
              </button>
            )}
            {"speechSynthesis" in window && (
              <button onClick={() => action("speak")}>
                <Volume2 />
                {pass ? (sound ? "Soundbox on" : "Soundbox") : "Read aloud"}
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
          {syncFailed && <p>Live status unavailable. Retrying…</p>}
          {sound && (
            <p>
              Announces UPI link requests while this tab is visible. Check your
              bank to confirm transfers.
            </p>
          )}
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
