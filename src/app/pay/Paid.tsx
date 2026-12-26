import { useEffect, useState, type FormEvent } from "react";
import { validUtr, type ClaimState } from "@/lib/claims";
import { ApiError } from "@/lib/browser";
import { claimState, sendClaim } from "@/lib/pass-client";
import type { Link } from "@/lib/seal";

const words = {
  en: {
    paid: "I’ve paid",
    label: "12-digit UTR",
    hint: "Open the payment in your UPI app and copy the number called UTR, UPI Ref No. or UPI transaction ID.",
    send: "Send to the receiver",
    busy: "Sending…",
    waiting: "Sent. The receiver will check their bank and confirm.",
    missing:
      "The receiver could not find this payment. Check the number and send it again.",
    received: "The receiver confirmed your payment.",
    change: "Change the number",
    again: "Make another payment",
    note: "MaskPay cannot see payments. Only the receiver can confirm yours.",
    failed: "Couldn’t send. Please try again.",
  },
  hi: {
    paid: "मैंने पैसे भेज दिए",
    label: "12 अंकों का UTR",
    hint: "अपने UPI ऐप में यह भुगतान खोलें और UTR, UPI Ref No. या UPI transaction ID वाला नंबर कॉपी करें।",
    send: "पाने वाले को भेजें",
    busy: "भेज रहे हैं…",
    waiting: "भेज दिया। पाने वाला अपना बैंक देखकर पुष्टि करेगा।",
    missing: "पाने वाले को यह भुगतान नहीं मिला। नंबर जाँचकर दोबारा भेजें।",
    received: "पाने वाले ने आपके भुगतान की पुष्टि कर दी।",
    change: "नंबर बदलें",
    again: "एक और भुगतान करें",
    note: "MaskPay भुगतान नहीं देख सकता। पुष्टि सिर्फ़ पाने वाला कर सकता है।",
    failed: "नहीं भेज सके। फिर कोशिश करें।",
  },
};

export default function Paid({
  link,
  receipt,
  lang,
  again,
}: {
  link: Link;
  receipt: string;
  lang: "en" | "hi";
  again: () => void;
}) {
  const [state, setState] = useState<ClaimState | "">("");
  const [asking, setAsking] = useState(false);
  const [utr, setUtr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const t = words[lang];

  // Also restores the state after the phone reloads this tab.
  useEffect(() => {
    if (state === "received") return;
    let disposed = false;
    let pending = false;
    let next: ReturnType<typeof setTimeout>;
    async function check() {
      // Returning to the tab must not start a second loop beside this one.
      if (pending || document.hidden || disposed) return;
      clearTimeout(next);
      pending = true;
      let wait = 8000;
      try {
        const now = await claimState(link, receipt);
        if (disposed) return;
        if (now.state) setState(now.state);
        // "Not found" can still be corrected, so keep asking.
        if (!now.state || now.state === "received") return;
      } catch (reason) {
        if (reason instanceof ApiError && [404, 410].includes(reason.status))
          return;
        // A stalled request already used up the wait, so ask again at once.
        if (reason instanceof Error && reason.name === "TimeoutError") wait = 0;
      } finally {
        pending = false;
      }
      if (!disposed) next = setTimeout(check, wait);
    }
    void check();
    document.addEventListener("visibilitychange", check);
    return () => {
      disposed = true;
      clearTimeout(next);
      document.removeEventListener("visibilitychange", check);
    };
  }, [link, receipt, state]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !validUtr(utr)) return;
    setBusy(true);
    setError("");
    try {
      setState((await sendClaim(link, receipt, utr)).state);
      setAsking(false);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : t.failed);
    } finally {
      setBusy(false);
    }
  }
  const form = asking || state === "missing";
  return (
    <div className="paid" data-state={state || "none"}>
      <p role="status" className="paid-state">
        {state && !(asking && state === "waiting") ? t[state] : ""}
      </p>
      {state === "received" ? (
        <button className="link" onClick={again}>
          {t.again}
        </button>
      ) : form ? (
        <form onSubmit={send}>
          <label>
            {t.label}
            <input
              className="utr"
              value={utr}
              onChange={(e) =>
                setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))
              }
              inputMode="numeric"
              autoComplete="off"
              pattern="\d{12}"
              aria-describedby="utr-hint"
              required
            />
          </label>
          <p className="small" id="utr-hint">
            {t.hint}
          </p>
          {error && (
            <p role="alert" className="problem">
              {error}
            </p>
          )}
          <button className="btn light big" disabled={busy}>
            {busy ? t.busy : t.send}
          </button>
        </form>
      ) : (
        <button
          className={state ? "link" : "btn light big"}
          onClick={() => setAsking(true)}
        >
          {state ? t.change : t.paid}
        </button>
      )}
      <p className="small">{t.note}</p>
    </div>
  );
}
