"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight } from "lucide-react";
import { ApiError } from "@/lib/browser";
import {
  openPass,
  usePass as spendPass,
  type OpenPass,
} from "@/lib/pass-client";
import { fromHash, token } from "@/lib/seal";
import { rupees } from "@/lib/upi-parser";
import { CLAIM_GRACE } from "@/lib/claims";
import Paid from "./Paid";

// Phones often drop this tab while the UPI app is open. Keep the receipt for
// this tab only, so coming back can continue. The UPI ID is not stored.
const saved = (id: string) => "maskpay_handoff_" + id;
type Saved = { receipt: string; pass: OpenPass };
function restore(): Saved | null {
  const link = fromHash(location.hash);
  if (!link) return null;
  try {
    const item: Saved = JSON.parse(sessionStorage.getItem(saved(link.id))!);
    const fresh =
      item?.pass.link.key === link.key &&
      item.pass.until + CLAIM_GRACE > Date.now();
    return fresh ? item : null;
  } catch {
    return null;
  }
}

const words = {
  en: {
    asks: "is asking you to pay",
    code: "4-digit code from the sender",
    go: "Continue to UPI app",
    busy: "Opening…",
    note: "You approve the payment in your UPI app. Check the name and amount there first.",
    open: "Open UPI app",
    scan: "On a computer? Scan this with your UPI app. It contains the full UPI ID.",
    expired: "This pass has expired.",
    left: (n: number) =>
      n === 1 ? "Works 1 more time" : `Works ${n} more times`,
    stop: "Can’t open this request",
    retry: "Try again",
    sender: "The sender typed this name. MaskPay has not checked it.",
    switch: "हिन्दी",
  },
  hi: {
    asks: "आपसे पैसे माँग रहे हैं",
    code: "भेजने वाले से मिला 4 अंकों का कोड",
    go: "UPI ऐप में आगे बढ़ें",
    busy: "खुल रहा है…",
    note: "भुगतान आप अपने UPI ऐप में मंज़ूर करेंगे। पहले वहाँ नाम और रकम जाँच लें।",
    open: "UPI ऐप खोलें",
    scan: "कंप्यूटर पर हैं? इसे अपने UPI ऐप से स्कैन करें। इसमें पूरी UPI ID है।",
    expired: "इस पास का समय ख़त्म हो गया है।",
    left: (n: number) => `${n} बार और चलेगा`,
    stop: "यह अनुरोध नहीं खुल सका",
    retry: "फिर कोशिश करें",
    sender: "यह नाम भेजने वाले ने लिखा है। MaskPay ने इसे जाँचा नहीं है।",
    switch: "English",
  },
};
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

export default function Handoff() {
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [pass, setPass] = useState<OpenPass | null>(null);
  const [uri, setUri] = useState("");
  const [pin, setPin] = useState("");
  const [closed, setClosed] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // The receipt once it has spent a use. It then allows one payment claim.
  const [used, setUsed] = useState("");
  const [late, setLate] = useState(false);
  // One receipt per visit. A retry after a lost reply does not spend a use.
  const receipt = useRef("");
  const t = words[lang];

  useEffect(() => {
    let turn = 0;
    async function load() {
      const mine = ++turn;
      receipt.current = token();
      setPass(null);
      setUri("");
      setPin("");
      setClosed("");
      setError("");
      setLate(false);
      const back = restore();
      setUsed(back?.receipt ?? "");
      if (back) {
        receipt.current = back.receipt;
        setPass(back.pass);
        return;
      }
      try {
        const next = await openPass(location.hash);
        if (mine === turn) setPass(next);
      } catch (reason) {
        if (mine === turn) setClosed(message(reason));
      }
    }
    const first = setTimeout(() => {
      if (navigator.language.startsWith("hi")) setLang("hi");
      void load();
    });
    window.addEventListener("hashchange", load);
    return () => {
      turn = -1;
      clearTimeout(first);
      window.removeEventListener("hashchange", load);
    };
  }, []);
  useEffect(() => {
    if (!pass) return;
    const timer = setTimeout(
      () => (used ? setLate(true) : setClosed(t.expired)),
      Math.max(0, pass.until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [pass, used, t.expired]);

  async function proceed(event?: FormEvent) {
    event?.preventDefault();
    if (busy || !pass) return;
    // Another link may open in this tab while the request is running.
    const mine = receipt.current;
    setBusy(true);
    setError("");
    try {
      const next = await spendPass(pass, mine, pin);
      if (receipt.current !== mine) return;
      setUri(next);
      setUsed(mine);
      try {
        const item: Saved = { receipt: mine, pass };
        sessionStorage.setItem(saved(pass.link.id), JSON.stringify(item));
      } catch {}
      if (/Android|iPhone|iPad/i.test(navigator.userAgent))
        location.href = next;
    } catch (reason) {
      if (receipt.current !== mine) return;
      if (
        !used &&
        reason instanceof ApiError &&
        [404, 410, 423].includes(reason.status)
      )
        setClosed(reason.message);
      else setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  function again() {
    sessionStorage.removeItem(saved(pass!.link.id));
    location.reload();
  }

  return (
    <section lang={lang} aria-busy={!pass && !closed}>
      {closed ? (
        <div role="alert">
          <h1>{t.stop}</h1>
          <p>{closed}</p>
          <button className="btn light" onClick={() => location.reload()}>
            {t.retry}
          </button>
        </div>
      ) : !pass ? (
        <div className="waiting" role="status" aria-label="Opening request">
          <i />
          <i />
          <i />
        </div>
      ) : (
        <>
          <h1>{pass.alias}</h1>
          <p>{t.asks}</p>
          <strong>{rupees(pass.amount)}</strong>
          {pass.note && <p className="note">{pass.note}</p>}
          <p className="handle">
            <span aria-hidden />
            {pass.masked.slice(pass.masked.indexOf("@"))}
          </p>
          {used ? (
            <>
              {late ? (
                <p className="small">{t.expired}</p>
              ) : uri ? (
                <>
                  <a className="btn big" href={uri}>
                    {t.open} <ArrowUpRight aria-hidden />
                  </a>
                  <QRCodeSVG
                    size={220}
                    value={uri}
                    marginSize={4}
                    bgColor="#efe6d5"
                    fgColor="#14120f"
                    title="Direct payment QR"
                  />
                  <p className="small">{t.scan}</p>
                </>
              ) : (
                <button
                  className="btn big"
                  disabled={busy}
                  onClick={() => proceed()}
                >
                  {busy ? t.busy : t.open} <ArrowUpRight aria-hidden />
                </button>
              )}
              {error && (
                <p role="alert" className="problem">
                  {error}
                </p>
              )}
              <Paid
                key={used}
                link={pass.link}
                receipt={used}
                lang={lang}
                again={again}
              />
            </>
          ) : (
            <form onSubmit={proceed}>
              {pass.pin && (
                <label>
                  {t.code}
                  <input
                    value={pin}
                    onChange={(e) =>
                      setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{4}"
                    required
                  />
                </label>
              )}
              {error && (
                <p role="alert" className="problem">
                  {error}
                </p>
              )}
              <button className="btn big" disabled={busy}>
                {busy ? t.busy : t.go} <ArrowUpRight aria-hidden />
              </button>
              <p className="small">
                {pass.limit ? t.left(pass.limit - pass.uses) + ". " : ""}
                {t.note}
              </p>
            </form>
          )}
          <p className="small">{t.sender}</p>
        </>
      )}
      <button
        className="language"
        lang={lang === "en" ? "hi" : "en"}
        onClick={() => setLang(lang === "en" ? "hi" : "en")}
      >
        {t.switch}
      </button>
    </section>
  );
}
