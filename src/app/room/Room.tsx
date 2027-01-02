"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight } from "lucide-react";
import { ApiError } from "@/lib/browser";
import { validUtr } from "@/lib/claims";
import {
  BadRoom,
  claimSeat,
  leaveSeat,
  openRoom,
  sameAmount,
  seatKey,
  takeSeat,
  type OpenRoom,
} from "@/lib/room-client";
import { fromHash, token, type Link } from "@/lib/seal";
import { rupees } from "@/lib/upi-parser";
import { usePoll } from "@/lib/usePoll";
import { PaymentTiles } from "@/components/Tiles";

const words = {
  en: {
    asks: "is splitting a bill with you",
    each: "each",
    pick: "Which one is you?",
    pickNote:
      "This phone keeps the name you pick. You see the UPI ID after that.",
    taken: "Taken",
    help: "Your name is taken or missing? Ask the person who sent this link.",
    you: "Paying as",
    leave: "Not me",
    open: "Open UPI app",
    scan: "On a computer? Scan this with your UPI app. It contains the full UPI ID.",
    paid: "I’ve paid",
    utr: "12-digit UTR (optional)",
    hint: "It helps them find your payment. Your UPI app calls it UTR, UPI Ref No. or UPI transaction ID.",
    send: "Tell them I paid",
    busy: "Sending…",
    waiting: "Sent. They will check their bank and confirm.",
    missing: "They could not find your payment. Check it and send again.",
    received: "They confirmed your payment.",
    change: "Add or change the UTR",
    freed:
      "The creator freed your name. Pick it again if you still need to pay.",
    ended: "This room has ended.",
    note: "MaskPay cannot see payments. Only the receiver can confirm yours.",
    sender: "The sender typed this name. MaskPay has not checked it.",
    offline: "Couldn’t update. Trying again…",
    stop: "Can’t open this room",
    retry: "Try again",
    failed: "Please try again.",
    switch: "हिन्दी",
  },
  hi: {
    asks: "आपके साथ बिल बाँट रहे हैं",
    each: "हर व्यक्ति",
    pick: "इनमें से आप कौन हैं?",
    pickNote: "चुना हुआ नाम इस फ़ोन से जुड़ जाएगा। उसके बाद UPI ID दिखेगी।",
    taken: "लिया जा चुका है",
    help: "आपका नाम पहले से लिया गया है या नहीं है? लिंक भेजने वाले से पूछें।",
    you: "आपका नाम",
    leave: "यह मैं नहीं हूँ",
    open: "UPI ऐप खोलें",
    scan: "कंप्यूटर पर हैं? इसे अपने UPI ऐप से स्कैन करें। इसमें पूरी UPI ID है।",
    paid: "मैंने पैसे भेज दिए",
    utr: "12 अंकों का UTR (ज़रूरी नहीं)",
    hint: "इससे उन्हें आपका भुगतान ढूँढने में मदद मिलेगी। UPI ऐप में इसे UTR, UPI Ref No. या UPI transaction ID कहते हैं।",
    send: "बताएँ कि पैसे भेज दिए",
    busy: "भेज रहे हैं…",
    waiting: "भेज दिया। वे अपना बैंक देखकर पुष्टि करेंगे।",
    missing: "उन्हें आपका भुगतान नहीं मिला। जाँचकर दोबारा भेजें।",
    received: "उन्होंने आपके भुगतान की पुष्टि कर दी।",
    change: "UTR जोड़ें या बदलें",
    freed: "बनाने वाले ने आपका नाम हटा दिया। भुगतान बाकी हो तो फिर चुनें।",
    ended: "इस रूम का समय ख़त्म हो गया है।",
    note: "MaskPay भुगतान नहीं देख सकता। पुष्टि सिर्फ़ पाने वाला कर सकता है।",
    sender: "यह नाम भेजने वाले ने लिखा है। MaskPay ने इसे जाँचा नहीं है।",
    offline: "अपडेट नहीं हो सका। फिर कोशिश हो रही है…",
    stop: "यह रूम नहीं खुल सका",
    retry: "फिर कोशिश करें",
    failed: "फिर कोशिश करें।",
    switch: "English",
  },
};
type Words = (typeof words)["en"];
/** Nothing on this page can fix these. */
const gone = (reason: unknown) =>
  reason instanceof BadRoom ||
  (reason instanceof ApiError && [404, 410].includes(reason.status));

export default function Room() {
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [hash, setHash] = useState<string | null>(null);
  const t = words[lang];
  useEffect(() => {
    const read = () => setHash(location.hash);
    const first = setTimeout(() => {
      if (navigator.language.startsWith("hi")) setLang("hi");
      read();
    });
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", read);
    };
  }, []);
  const link = hash === null ? null : fromHash(hash);
  return (
    <section lang={lang}>
      {hash === null ? (
        <Loading />
      ) : link ? (
        <Seats key={hash} link={link} t={t} />
      ) : (
        <Closed
          t={t}
          reason="Invalid or outdated room link. Ask for a new one."
        />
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
const Loading = () => (
  <div className="waiting" role="status" aria-label="Opening room">
    <i />
    <i />
    <i />
  </div>
);
const Closed = ({ t, reason }: { t: Words; reason: string }) => (
  <div role="alert">
    <h1>{t.stop}</h1>
    <p>{reason}</p>
    <button className="btn light" onClick={() => location.reload()}>
      {t.retry}
    </button>
  </div>
);

function Seats({ link, t }: { link: Link; t: Words }) {
  const [room, setRoom] = useState<OpenRoom | null>(null);
  const [closed, setClosed] = useState("");
  const [offline, setOffline] = useState(false);
  const [freed, setFreed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [utr, setUtr] = useState("");
  const [spare] = useState(token);
  const [reference] = useState(token);
  // Read each time, because another tab may have picked a name meanwhile.
  const key = () => seatKey(link.id) ?? spare;
  // Counts this device's own changes, to drop a reply from before one.
  const changes = useRef(0);
  const [late, setLate] = useState(false);

  const refresh = usePoll(async (patience) => {
    const before = changes.current;
    try {
      const next = await openRoom(link, key(), reference, patience);
      if (changes.current !== before) return true;
      if (room?.mine && !next.mine) setFreed(true);
      setRoom(next);
      setLate(next.until <= Date.now());
      setOffline(false);
      return next.mine?.state !== "received";
    } catch (reason) {
      if (gone(reason)) {
        setClosed((reason as Error).message);
        return false;
      }
      setOffline(true);
      throw reason;
    }
  }, 8000);

  async function act(run: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setFreed(false);
    changes.current++;
    try {
      await run();
      // It worked. If only this reply is lost, the next check catches up.
      const next = await openRoom(link, key(), reference).catch(() => null);
      if (next) setRoom(next);
      setAsking(false);
    } catch (reason) {
      if (gone(reason)) setClosed((reason as Error).message);
      else setError(reason instanceof Error ? reason.message : t.failed);
    } finally {
      changes.current++;
      setBusy(false);
      refresh();
    }
  }

  if (closed) return <Closed t={t} reason={closed} />;
  if (!room)
    return (
      <>
        <Loading />
        {offline && <p role="status">{t.offline}</p>}
      </>
    );
  const { mine } = room;
  const equal = sameAmount(room.amounts);
  const amount = mine ? room.amounts[mine.seat] : equal;
  const form = asking || mine?.state === "missing";
  function send(event: FormEvent) {
    event.preventDefault();
    if (!mine || (utr && !validUtr(utr))) return;
    void act(() => claimSeat(link, key(), mine.seat, utr));
  }
  return (
    <>
      <h1>{room.alias}</h1>
      <p>{t.asks}</p>
      {amount && (
        <strong>
          {rupees(amount)} {!mine && <small>{t.each}</small>}
        </strong>
      )}
      {room.note && <p className="note">{room.note}</p>}
      <p className="handle">
        <span aria-hidden />
        {room.masked.slice(room.masked.indexOf("@"))}
      </p>
      {freed && !mine && (
        <p role="status" className="problem">
          {t.freed}
        </p>
      )}
      {!mine ? (
        <>
          <h2>{t.pick}</h2>
          <ul className="names">
            {room.names.map((name, seat) => (
              <li key={seat}>
                <button
                  disabled={busy || room.taken[seat]}
                  onClick={() =>
                    act(() => takeSeat(link, key(), seat, room.until))
                  }
                >
                  <b>{name}</b>
                  {room.taken[seat] ? (
                    <span>{t.taken}</span>
                  ) : (
                    !equal && <i>{rupees(room.amounts[seat])}</i>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="problem">
              {error}
            </p>
          )}
          <p className="small">{t.pickNote}</p>
          <p className="small">{t.help}</p>
        </>
      ) : (
        <>
          <p className="me">
            <span>
              {t.you} <b>{room.names[mine.seat]}</b>
            </span>
            {!mine.state && (
              <button
                className="link"
                disabled={busy}
                onClick={() => act(() => leaveSeat(link, key()))}
              >
                {t.leave}
              </button>
            )}
          </p>
          {late ? (
            <p className="small">{t.ended}</p>
          ) : (
            (!mine.state || mine.state === "missing") && (
              <>
                <a className="btn big" href={mine.uri}>
                  {t.open} <ArrowUpRight aria-hidden />
                </a>
                <div className="desk">
                  <QRCodeSVG
                    size={220}
                    value={mine.uri}
                    marginSize={4}
                    bgColor="#efe6d5"
                    fgColor="#14120f"
                    title="Direct payment QR"
                  />
                  <p className="small">{t.scan}</p>
                </div>
              </>
            )
          )}
          <div className="paid" data-state={mine.state || "none"}>
            <PaymentTiles
              state={asking && mine.state === "waiting" ? "" : mine.state}
            />
            <p role="status" className="paid-state">
              {mine.state && !(asking && mine.state === "waiting")
                ? t[mine.state]
                : ""}
            </p>
            {mine.state === "received" ? null : form ? (
              <form onSubmit={send}>
                <label>
                  {t.utr}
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
                  />
                </label>
                <p className="small" id="utr-hint">
                  {t.hint}
                </p>
                <button className="btn light big" disabled={busy}>
                  {busy ? t.busy : t.send}
                </button>
              </form>
            ) : (
              <button
                className={mine.state ? "link" : "btn light big"}
                onClick={() => setAsking(true)}
              >
                {mine.state ? t.change : t.paid}
              </button>
            )}
            {error && (
              <p role="alert" className="problem">
                {error}
              </p>
            )}
            <p className="small">{t.note}</p>
          </div>
        </>
      )}
      {offline && (
        <p role="status" className="small">
          {t.offline}
        </p>
      )}
      <p className="small">{t.sender}</p>
    </>
  );
}
