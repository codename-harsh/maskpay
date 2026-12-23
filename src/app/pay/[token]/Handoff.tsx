"use client";

import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { request } from "@/lib/browser";
import { rupees, type PublicPass } from "@/lib/upi-parser";

export default function Handoff({
  token,
  pass,
}: {
  token: string;
  pass: PublicPass;
}) {
  const [uri, setUri] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () => setError("This pass has expired."),
      Math.max(0, pass.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [pass.expires]);
  async function proceed() {
    if (busy) return;
    setBusy(true);
    try {
      const data = await request<{ uri: string }>("/api/resolve/" + token, {});
      setUri(data.uri);
      if (/Android|iPhone|iPad/i.test(navigator.userAgent))
        location.href = data.uri;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t open this pass.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="eyebrow">
        <ShieldCheck size={17} />
        Payment request
      </div>
      <h1>{pass.alias}</h1>
      <div>{pass.masked}</div>
      <strong>{rupees(pass.amount)}</strong>
      {pass.note && <p>{pass.note}</p>}
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <button className="btn" onClick={() => location.reload()}>
            Check again
          </button>
        </div>
      ) : uri ? (
        <>
          <QRCodeSVG
            size={240}
            value={uri}
            marginSize={4}
            title="Direct payment QR"
          />
          <a className="btn" href={uri}>
            Open UPI app <ArrowUpRight size={18} />
          </a>
          <p>
            Or scan this direct QR in your UPI app. It contains the full payment
            ID.
          </p>
        </>
      ) : (
        <>
          <button className="btn" disabled={busy} onClick={proceed}>
            {busy ? "Checking pass…" : "Continue to UPI"}{" "}
            <ArrowUpRight size={18} />
          </button>
          <p>
            {pass.limit
              ? "Continuing uses one of " +
                (pass.limit - pass.uses) +
                " remaining requests. "
              : ""}
            Approve only in your UPI app.
          </p>
        </>
      )}
      <small>
        Display names are set by the sender. Check the recipient and amount in
        your payment app before paying.
      </small>
    </section>
  );
}
