"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import QRCode from "qrcode";
import Link from "next/link";
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from "framer-motion";

/* ──────────────────────────────────────────────────────────────── */
/*  TYPES                                                           */
/* ──────────────────────────────────────────────────────────────── */
type Persona = { id: string; label: string; vpa: string; alias: string };

const DEFAULT_PERSONAS: Persona[] = [
  { id: "p1", label: "PERSONAL",  vpa: "6969@upi",      alias: "XavieR"       },
  { id: "p2", label: "FREELANCE", vpa: "studio69@upi",  alias: "Harsh Studio"  },
  { id: "p3", label: "SQUAD",     vpa: "squad69@upi",   alias: "Squad Pool"    },
];

/* ──────────────────────────────────────────────────────────────── */
/*  DESIGN TOKENS                                                   */
/* ──────────────────────────────────────────────────────────────── */
const C = {
  bg:     "#09090B",
  panel:  "#111114",
  border: "#232329",
  text:   "#F4F4F5",
  muted:  "#71717A",
  orange: "#FF4D00",
  mint:   "#00E599",
};

/* spring config — snappy, never sluggish */
const SPRING = { type: "spring", stiffness: 420, damping: 32 } as const;
const FAST   = { duration: 0.18, ease: "easeOut" }              as const;

/* ──────────────────────────────────────────────────────────────── */
/*  REUSABLE ATOMS                                                  */
/* ──────────────────────────────────────────────────────────────── */
function SectionHeader({ n, label }: { n: string; label: string }) {
  return (
    <div style={{ borderBottom: `1px solid ${C.border}`, paddingBottom: 10, marginBottom: 16, display: "flex", alignItems: "baseline", gap: 8 }}>
      <span style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.18em", color: C.orange }}>{n} //</span>
      <span style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: "0.14em", color: C.muted }}>{label}</span>
    </div>
  );
}

function SegBtn({ active, onClick, children, layoutId }: { active: boolean; onClick: () => void; children: React.ReactNode; layoutId?: string }) {
  return (
    <button
      onClick={onClick}
      style={{ flex: 1, fontFamily: "monospace", fontSize: 10, letterSpacing: "0.1em", padding: "7px 0", background: "rgba(0, 0, 0, 0)", color: active ? C.bg : C.muted, border: "none", cursor: "pointer", fontWeight: active ? 700 : 400, position: "relative", zIndex: 1 }}
    >
      {active && (
        <motion.span
          layoutId={layoutId ?? "seg-active"}
          style={{ position: "absolute", inset: 0, background: C.orange, zIndex: -1 }}
          transition={SPRING}
        />
      )}
      {children}
    </button>
  );
}

function HInput({ label, value, onChange, placeholder, mono, prefix, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; prefix?: string; type?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted }}>{label}</label>
      <div style={{ position: "relative" }}>
        {prefix && <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", fontFamily: "monospace", fontSize: 12, color: C.muted }}>{prefix}</span>}
        <input
          type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          style={{ width: "100%", background: C.bg, border: `1px solid ${C.border}`, color: C.text, fontFamily: mono ? "monospace" : "inherit", fontSize: 12, padding: prefix ? "8px 10px 8px 22px" : "8px 10px", outline: "none", boxSizing: "border-box", transition: "border-color .15s" }}
          onFocus={(e) => (e.currentTarget.style.borderColor = C.orange)}
          onBlur={(e)  => (e.currentTarget.style.borderColor = C.border)}
        />
      </div>
    </div>
  );
}

function PillGroup<T extends string | number>({ options, active, onSelect, layoutId }: { options: { label: string; value: T }[]; active: T; onSelect: (v: T) => void; layoutId: string }) {
  return (
    <div style={{ display: "flex", border: `1px solid ${C.border}`, background: C.bg, overflow: "hidden" }}>
      {options.map((o) => (
        <SegBtn key={String(o.value)} active={active === o.value} onClick={() => onSelect(o.value)} layoutId={layoutId}>
          {o.label}
        </SegBtn>
      ))}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────── */
/*  BURN PARTICLE CANVAS                                            */
/*  Overlays the QR card during kill sequence                      */
/* ──────────────────────────────────────────────────────────────── */
function BurnOverlay({ active, onDone }: { active: boolean; onDone: () => void }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!active) return;
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const W = cv.offsetWidth, H = cv.offsetHeight;
    cv.width = W * (window.devicePixelRatio || 1);
    cv.height = H * (window.devicePixelRatio || 1);
    ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);

    /* seed PRNG */
    let s = 42;
    const rng = () => {
      s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) | 0;
      return (s >>> 0) / 0xffffffff;
    };

    /* create particle grid matching QR pixel squares */
    const COLS = 29, ROWS = 29;
    const cellW = W / COLS, cellH = H / ROWS;
    type Particle = { x: number; y: number; vx: number; vy: number; alpha: number; decay: number; delay: number; hue: number };
    const particles: Particle[] = [];
    for (let gy = 0; gy < ROWS; gy++) for (let gx = 0; gx < COLS; gx++) {
      const delay = ((gx + ROWS - 1 - gy) / (COLS + ROWS)) * 0.55 + rng() * 0.3;
      particles.push({
        x: gx * cellW + cellW / 2, y: gy * cellH + cellH / 2,
        vx: (rng() - 0.5) * 3.5,
        vy: -(rng() * 4 + 2),
        alpha: 1, decay: 0.018 + rng() * 0.012,
        delay,
        hue: rng() < 0.6 ? 16 : (rng() < 0.5 ? 36 : 0), // orange / amber / red
      });
    }

    let elapsed = 0;
    let allDone = false;

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      elapsed += 0.016;
      let alive = 0;

      for (const p of particles) {
        if (elapsed < p.delay) { alive++; continue; }
        p.vy += 0.12;        // gravity
        p.vx *= 0.97;        // drag
        p.x  += p.vx;
        p.y  += p.vy;
        p.alpha -= p.decay;
        if (p.alpha <= 0) continue;
        alive++;

        const size = cellW * 0.75;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = `hsl(${p.hue},100%,55%)`;
        ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
      }

      ctx.globalAlpha = 1;

      if (alive === 0 && !allDone) { allDone = true; onDoneRef.current(); return; }
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(rafRef.current); };
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={cvRef}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 10 }}
    />
  );
}

/* ──────────────────────────────────────────────────────────────── */
/*  3D QR CARD WITH MOUSE TILT + SCAN-LINE + BURN                  */
/* ──────────────────────────────────────────────────────────────── */
function QrCard({
  revoked, qrDataUrl, alias, maskedVpa, amount, note, mode, burnLimit,
  secondsLeft, onRotate, onDownload, onCopy, onSoundbox, onKill, copied, token,
}: {
  revoked: boolean; qrDataUrl: string; alias: string; maskedVpa: string;
  amount: string; note: string; mode: "A" | "B"; burnLimit: number;
  secondsLeft: number; onRotate: () => void; onDownload: () => void;
  onCopy: () => void; onSoundbox: () => void; onKill: () => void;
  copied: boolean; token: string;
}) {
  const cardRef  = useRef<HTMLDivElement>(null);
  const isMobile = useRef(false);

  /* 3D tilt via framer-motion spring values */
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const springX = useSpring(rawX, { stiffness: 180, damping: 22 });
  const springY = useSpring(rawY, { stiffness: 180, damping: 22 });
  const rotX = useTransform(springX, [-1, 1], ["5deg", "-5deg"]);
  const rotY = useTransform(springY, [-1, 1], ["-7deg", "7deg"]);

  /* specular sheen position */
  const sheenX = useTransform(springY, [-1, 1], ["0%", "100%"]);
  const sheenY = useTransform(springX, [-1, 1], ["0%", "100%"]);

  /* scan-line state */
  const [scanning, setScanning] = useState(false);
  const [burning,  setBurning]  = useState(false);
  const [burned,   setBurned]   = useState(false);

  /* trigger scan-line whenever a new QR data URL arrives */
  const prevQr = useRef("");
  useEffect(() => {
    if (qrDataUrl && qrDataUrl !== prevQr.current && !revoked) {
      prevQr.current = qrDataUrl;
      setScanning(true);
      const t = setTimeout(() => setScanning(false), 900);
      return () => clearTimeout(t);
    }
  }, [qrDataUrl, revoked]);

  /* reset burn when revoked resets */
  useEffect(() => {
    if (!revoked) { setBurning(false); setBurned(false); }
  }, [revoked]);

  /* detect touch/mobile */
  useEffect(() => {
    isMobile.current = window.matchMedia("(max-width: 860px)").matches;
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMobile.current) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width  - 0.5) * 2;
    const ny = ((e.clientY - rect.top)  / rect.height - 0.5) * 2;
    rawX.set(ny); rawY.set(nx);
  };
  const handleMouseLeave = () => { rawX.set(0); rawY.set(0); };

  const handleKill = () => {
    setBurning(true);
  };
  const handleBurnDone = useCallback(() => {
    setBurning(false);
    setBurned(true);
    onKill();
  }, [onKill]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div style={{ position: "sticky", top: 60 }}>
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: rotX, rotateY: rotY,
          transformStyle: "preserve-3d",
          perspective: 1200,
          border: `1px solid ${C.border}`,
          background: C.panel,
          position: "relative",
        }}
        transition={FAST}
      >
        {/* specular sheen */}
        <motion.div
          style={{
            position: "absolute", inset: 0, pointerEvents: "none", zIndex: 2,
            background: `radial-gradient(ellipse at ${sheenX} ${sheenY}, rgba(255,255,255,0.045) 0%, transparent 70%)`,
          }}
        />

        {/* frame top bar */}
        <div style={{ borderBottom: `1px solid ${C.border}`, padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted }}>PASS OUTPUT UNIT</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <motion.span
              key={secondsLeft < 60 ? "low" : "ok"}
              animate={{ color: secondsLeft < 60 ? C.orange : C.text }}
              style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", display: "inline-block" }}
              transition={FAST}
            >
              TTL {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
            </motion.span>
            <motion.span
              animate={{ background: revoked ? C.orange : C.mint, boxShadow: `0 0 6px ${revoked ? C.orange : C.mint}` }}
              style={{ width: 6, height: 6, borderRadius: "50%", display: "inline-block" }}
              transition={{ duration: 0.4 }}
            />
          </div>
        </div>

        {/* pass meta */}
        <div style={{ padding: "14px 16px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, marginBottom: 2 }}>MERCHANT ALIAS</div>
            <div style={{ fontFamily: "monospace", fontSize: 15, color: C.text, fontWeight: 700 }}>{alias || "—"}</div>
            <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted }}>{maskedVpa}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <AnimatePresence mode="wait">
              {amount ? (
                <motion.div key="amount" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={FAST}
                  style={{ background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 900, fontSize: 18, padding: "4px 12px" }}>
                  ₹{amount}
                </motion.div>
              ) : (
                <motion.div key="open" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FAST}
                  style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, border: `1px solid ${C.border}`, padding: "4px 10px", letterSpacing: "0.1em" }}>
                  OPEN AMT
                </motion.div>
              )}
            </AnimatePresence>
            <div style={{ fontFamily: "monospace", fontSize: 8, color: C.muted, marginTop: 4, letterSpacing: "0.1em" }}>
              {mode === "B" ? "DIRECT UPI" : "WEB SHIELD"} // MAX ×{burnLimit}
            </div>
          </div>
        </div>

        {/* QR display area — dot-grid + 3D depth + scan-line + burn overlay */}
        <div
          style={{
            padding: 24, display: "flex", alignItems: "center", justifyContent: "center",
            backgroundImage: `radial-gradient(${C.border} 1px, transparent 0)`,
            backgroundSize: "16px 16px",
            minHeight: 280, position: "relative", overflow: "hidden",
          }}
        >
          {/* burn particle overlay */}
          <BurnOverlay active={burning} onDone={handleBurnDone} />

          <AnimatePresence mode="wait">
            {revoked || burned ? (
              <motion.div key="revoked" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={SPRING} style={{ textAlign: "center", position: "relative", zIndex: 5 }}>
                <div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 14, color: C.orange, letterSpacing: "0.14em", marginBottom: 8 }}>STATUS: REVOKED</div>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted }}>Click NEW PASS to mint a fresh token.</div>
              </motion.div>
            ) : qrDataUrl ? (
              <motion.div
                key="qr"
                style={{ position: "relative", transformStyle: "preserve-3d" }}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={SPRING}
              >
                {/* QR image — slight Z elevation */}
                <motion.img
                  src={qrDataUrl}
                  alt="Scannable UPI QR"
                  style={{ width: 220, height: 220, imageRendering: "pixelated", border: `1px solid ${C.border}`, display: "block", translateZ: 20 }}
                />

                {/* phosphor mint scan-line sweep */}
                <AnimatePresence>
                  {scanning && (
                    <motion.div
                      key="scanline"
                      initial={{ top: 0, opacity: 0.9 }}
                      animate={{ top: "100%", opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.85, ease: "linear" }}
                      style={{
                        position: "absolute", left: -4, right: -4, height: 2,
                        background: `linear-gradient(90deg, transparent, ${C.mint}, transparent)`,
                        boxShadow: `0 0 10px ${C.mint}, 0 0 24px ${C.mint}44`,
                        pointerEvents: "none",
                      }}
                    />
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={FAST}
                style={{ fontFamily: "monospace", fontSize: 10, color: C.muted, letterSpacing: "0.1em" }}>
                ENCODING QR…
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* mode indicator */}
        <div style={{ borderTop: `1px solid ${C.border}`, padding: "8px 16px", textAlign: "center" }}>
          <span style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, letterSpacing: "0.1em" }}>
            {mode === "B" ? "SCANS IN GPAY • PHONEPE • PAYTM • FAMPAY" : "OPENS WEB SHIELD ON CAMERA SCAN"}
          </span>
          {note && <div style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, marginTop: 3 }}>"{note}"</div>}
        </div>

        {/* action rail */}
        <div style={{ borderTop: `1px solid ${C.border}`, display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr" }}>
          {[
            { label: "ROTATE",   onClick: onRotate   },
            { label: "SAVE PNG", onClick: onDownload  },
            { label: copied ? "COPIED!" : "COPY URL", onClick: onCopy },
            { label: "SOUNDBOX", onClick: onSoundbox  },
          ].map((btn, i) => (
            <motion.button
              key={btn.label} onClick={btn.onClick}
              whileHover={{ background: "#1a1a1d", color: C.text }}
              whileTap={{ scale: 0.96 }}
              style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.1em", padding: "11px 0", background: "rgba(0, 0, 0, 0)", color: C.muted, border: "none", borderRight: i < 3 ? `1px solid ${C.border}` : "none", cursor: "pointer" }}
              transition={FAST}
            >
              {btn.label}
            </motion.button>
          ))}
        </div>

        {/* KILL switch */}
        <div style={{ borderTop: `1px solid ${C.border}` }}>
          <motion.button
            onClick={handleKill}
            disabled={revoked || burning || burned}
            whileHover={!revoked && !burning ? { background: "#2d0a00" } : undefined}
            whileTap={!revoked && !burning ? { scale: 0.98 } : undefined}
            animate={{ color: revoked || burned ? C.orange : "#ef4444" }}
            style={{ width: "100%", fontFamily: "monospace", fontWeight: 700, fontSize: 10, letterSpacing: "0.14em", padding: "13px 0", background: "rgba(0, 0, 0, 0)", border: "none", cursor: revoked || burning || burned ? "default" : "pointer" }}
            transition={FAST}
          >
            {burning ? "■ BURNING…" : revoked || burned ? "■ PASS TERMINATED" : "⏻ KILL QR"}
          </motion.button>
        </div>
      </motion.div>

      {/* token label */}
      <div style={{ marginTop: 10, fontFamily: "monospace", fontSize: 9, color: C.muted, letterSpacing: "0.1em", textAlign: "center" }}>TOKEN: {token}</div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────── */
/*  DASHBOARD PAGE                                                  */
/* ──────────────────────────────────────────────────────────────── */
export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<"studio" | "split" | "personas" | "creator">("studio");
  const [vpa,       setVpa]       = useState("6969@upi");
  const [alias,     setAlias]     = useState("XavieR");
  const [mode,      setMode]      = useState<"A" | "B">("B");
  const [ttl,       setTtl]       = useState(15);
  const [burnLimit, setBurnLimit] = useState(3);
  const [amount,    setAmount]    = useState("");
  const [note,      setNote]      = useState("");
  const [token,     setToken]     = useState("mp_8f92a1c0");
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [revoked,   setRevoked]   = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied,    setCopied]    = useState(false);

  const [billTotal,   setBillTotal]   = useState("1200");
  const [splitCount,  setSplitCount]  = useState(4);
  const [tipPercent,  setTipPercent]  = useState(0);

  const [personas,        setPersonas]        = useState<Persona[]>(DEFAULT_PERSONAS);
  const [newPersonaLabel, setNewPersonaLabel] = useState("");
  const [activePersonaId, setActivePersonaId] = useState("p1");

  const [kudos,     setKudos]     = useState(128);
  const [kudosGiven, setKudosGiven] = useState(false);

  /* init */
  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.removeItem("maskpay_personas_v1");
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("vpa"))   setVpa(sp.get("vpa")!);
    if (sp.get("alias")) setAlias(sp.get("alias")!);
    const saved = localStorage.getItem("maskpay_personas_v2");
    if (saved) { try { setPersonas(JSON.parse(saved)); } catch {} }
  }, []);

  const rotateToken = useCallback(() => {
    setToken("mp_" + Math.random().toString(16).substring(2, 10));
    setSecondsLeft(ttl * 60);
    setRevoked(false);
  }, [ttl]);

  useEffect(() => { setSecondsLeft(ttl * 60); }, [ttl]);

  useEffect(() => {
    if (revoked) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => { if (prev <= 1) { rotateToken(); return ttl * 60; } return prev - 1; });
    }, 1000);
    return () => clearInterval(t);
  }, [revoked, ttl, rotateToken]);

  const perPersonAmount = Math.ceil(
    ((Number(billTotal) || 0) * (1 + tipPercent / 100)) / Math.max(1, splitCount)
  );

  const maskedVpa = vpa.includes("@")
    ? vpa.slice(0, 2) + "••••••@" + vpa.split("@")[1]
    : vpa;

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://maskpay-umber.vercel.app";
    const exp = Date.now() + secondsLeft * 1000;
    const params = new URLSearchParams({ pa: vpa.trim() || "6969@upi", pn: alias.trim() || "MaskPay_User", am: amount.trim(), tn: note.trim(), exp: String(exp), lim: String(burnLimit) });
    return `${origin}/pay/${token}?${params.toString()}`;
  }, [vpa, alias, amount, note, secondsLeft, burnLimit, token]);

  const getUpiUri = useCallback(() => {
    const cleanVpa = vpa.trim() || "6969@upi";
    let uri = `upi://pay?pa=${cleanVpa}&pn=${encodeURIComponent(alias.trim() || "MaskPay")}&cu=INR`;
    if (amount.trim() && !isNaN(Number(amount)) && Number(amount) > 0) uri += `&am=${Number(amount).toFixed(2)}`;
    if (note.trim()) uri += `&tn=${encodeURIComponent(note.trim())}`;
    return uri;
  }, [vpa, alias, amount, note]);

  useEffect(() => {
    if (revoked) { setQrDataUrl(""); return; }
    const payload = mode === "B" ? getUpiUri() : getShareUrl();
    QRCode.toDataURL(payload, { width: 480, margin: 2, color: { dark: "#09090b", light: "#ffffff" }, errorCorrectionLevel: "M" })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error(err));
  }, [mode, getUpiUri, getShareUrl, revoked]);

  const handleCopy = () => {
    navigator.clipboard.writeText(getShareUrl());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const speakSoundbox = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const text = amount ? `MaskPay pass active for ${alias}. Locked amount Rupees ${amount}.` : `MaskPay pass active for ${alias}. Ready to scan.`;
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.02;
    window.speechSynthesis.speak(u);
  };

  const handleSavePersona = () => {
    if (!vpa.trim()) return;
    const item: Persona = { id: "p_" + Date.now(), label: newPersonaLabel.trim() || alias || "Custom", vpa: vpa.trim(), alias: alias.trim() || "MaskPay" };
    const updated = [...personas, item];
    setPersonas(updated); setActivePersonaId(item.id); setNewPersonaLabel("");
    if (typeof window !== "undefined") localStorage.setItem("maskpay_personas_v2", JSON.stringify(updated));
  };

  const handleDeletePersona = (id: string) => {
    const updated = personas.filter((p) => p.id !== id);
    setPersonas(updated);
    if (typeof window !== "undefined") localStorage.setItem("maskpay_personas_v2", JSON.stringify(updated));
  };

  const applySplitToQr = () => {
    setAmount(String(perPersonAmount)); setBurnLimit(splitCount);
    setNote(`Split Bill (${splitCount} way)`); rotateToken(); setActiveTab("studio");
  };

  const handleDownloadPoster = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 720; canvas.height = 960;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.fillStyle = "#09090b"; ctx.fillRect(0, 0, 720, 960);
    ctx.fillStyle = "#121216"; ctx.strokeStyle = "#27272a"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(48, 48, 624, 864, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#a1a1aa"; ctx.font = "600 18px monospace"; ctx.fillText("MASKPAY VERIFIED PASS", 96, 115);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 42px sans-serif"; ctx.fillText(alias || "Merchant", 96, 168);
    ctx.fillStyle = "#71717a"; ctx.font = "500 20px monospace"; ctx.fillText(`UPI: ${maskedVpa}`, 96, 204);
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.roundRect(140, 245, 440, 440, 4); ctx.fill();
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 160, 265, 400, 400);
      ctx.fillStyle = "#18181b"; ctx.beginPath(); ctx.roundRect(140, 720, 440, 78, 4); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.font = "bold 26px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(amount ? `Pay ₹${amount} • Scan with any UPI App` : "Scan with GPay • PhonePe • Paytm", 360, 768);
      ctx.fillStyle = "#71717a"; ctx.font = "500 17px sans-serif";
      ctx.fillText("Crafted by @codenameharsh07 • maskpay-umber.vercel.app", 360, 865);
      const a = document.createElement("a"); a.href = canvas.toDataURL("image/png");
      a.download = `MaskPay-Pass-${alias || "QR"}.png`; a.click();
    };
    img.src = qrDataUrl;
  };

  const TABS = [
    { id: "studio"   as const, label: "01 // QR STUDIO"    },
    { id: "split"    as const, label: "02 // BILL SPLITTER" },
    { id: "personas" as const, label: "03 // PERSONA VAULT" },
    { id: "creator"  as const, label: "04 // AUTHOR"        },
  ];

  /* ── render ── */
  return (
    <div style={{ background: C.bg, minHeight: "100svh", color: C.text, fontFamily: "'Inter Tight', 'Segoe UI', system-ui, sans-serif" }} className="flex flex-col">

      {/* 48px header */}
      <header style={{ height: 48, borderBottom: `1px solid ${C.border}`, background: C.panel, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 20px", position: "sticky", top: 0, zIndex: 30 }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
          <span style={{ background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 900, fontSize: 11, letterSpacing: "0.1em", padding: "2px 7px" }}>M</span>
          <span style={{ fontFamily: "monospace", fontSize: 11, letterSpacing: "0.14em", color: C.text, fontWeight: 700 }}>MASKPAY</span>
          <span style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, letterSpacing: "0.1em" }}>// STUDIO</span>
        </Link>

        {/* persona pills */}
        <div className="hidden md:flex" style={{ border: `1px solid ${C.border}`, display: "flex", position: "relative" }}>
          {personas.slice(0, 3).map((p) => (
            <button
              key={p.id}
              onClick={() => { setVpa(p.vpa); setAlias(p.alias); setActivePersonaId(p.id); }}
              style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.12em", padding: "5px 14px", background: "rgba(0, 0, 0, 0)", color: activePersonaId === p.id ? C.bg : C.muted, border: "none", cursor: "pointer", fontWeight: activePersonaId === p.id ? 700 : 400, position: "relative", zIndex: 1, transition: "color .15s" }}
            >
              {activePersonaId === p.id && (
                <motion.span layoutId="persona-pill-active" style={{ position: "absolute", inset: 0, background: C.orange, zIndex: -1 }} transition={SPRING} />
              )}
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <motion.span animate={{ background: revoked ? C.orange : C.mint, boxShadow: `0 0 5px ${revoked ? C.orange : C.mint}` }} style={{ width: 5, height: 5, borderRadius: "50%", display: "inline-block" }} transition={{ duration: 0.4 }} />
            <span style={{ fontFamily: "monospace", fontSize: 9, color: revoked ? C.orange : C.mint, letterSpacing: "0.12em" }}>{revoked ? "REVOKED" : "LIVE"}</span>
          </span>
          <motion.button onClick={rotateToken} whileHover={{ opacity: 0.85 }} whileTap={{ scale: 0.95 }}
            style={{ background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 700, fontSize: 9, letterSpacing: "0.1em", padding: "5px 14px", border: "none", cursor: "pointer" }}>
            NEW PASS
          </motion.button>
        </div>
      </header>

      {/* tab bar */}
      <div style={{ borderBottom: `1px solid ${C.border}`, display: "flex", overflowX: "auto", position: "relative" }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", padding: "12px 20px", whiteSpace: "nowrap", background: "rgba(0, 0, 0, 0)", border: "none", color: activeTab === tab.id ? C.text : C.muted, cursor: "pointer", position: "relative", marginBottom: -1 }}
          >
            {activeTab === tab.id && (
              <motion.span layoutId="tab-underline" style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 2, background: C.orange }} transition={SPRING} />
            )}
            {tab.label}
          </button>
        ))}
      </div>

      {/* cockpit grid */}
      <main style={{ flex: 1, maxWidth: 1200, margin: "0 auto", width: "100%", padding: "24px 20px" }}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">

          {/* LEFT control deck */}
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING}
            style={{ border: `1px solid ${C.border}`, background: C.panel }}
          >
            <AnimatePresence mode="wait">

              {activeTab === "studio" && (
                <motion.div key="studio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FAST} style={{ padding: 24 }}>
                  <SectionHeader n="01" label="PERSONA VAULT" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                    <HInput label="UPI ID" value={vpa} onChange={setVpa} placeholder="6969@upi" mono />
                    <HInput label="DISPLAY ALIAS" value={alias} onChange={setAlias} placeholder="XavieR" />
                  </div>

                  <SectionHeader n="02" label="AMOUNT & NOTE" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                    <HInput label="LOCK AMOUNT (₹)" value={amount} onChange={setAmount} placeholder="Open" prefix="₹" type="number" mono />
                    <HInput label="PAYMENT NOTE" value={note} onChange={setNote} placeholder="Coffee / Order #12" />
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 24 }}>
                    {["50","100","250","500","1000"].map((amt) => (
                      <motion.button key={amt} onClick={() => setAmount(amount === amt ? "" : amt)}
                        whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                        style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: "0.08em", padding: "4px 10px", background: amount === amt ? C.orange : "transparent", color: amount === amt ? C.bg : C.muted, border: `1px solid ${amount === amt ? C.orange : C.border}`, cursor: "pointer", transition: "all .15s" }}>
                        ₹{amt}
                      </motion.button>
                    ))}
                    {amount && (
                      <motion.button onClick={() => setAmount("")} whileTap={{ scale: 0.96 }}
                        style={{ fontFamily: "monospace", fontSize: 10, padding: "4px 10px", background: "rgba(0, 0, 0, 0)", color: C.muted, border: `1px solid ${C.border}`, cursor: "pointer" }}>
                        CLEAR
                      </motion.button>
                    )}
                  </div>

                  <SectionHeader n="03" label="EXPIRY & SHIELD" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, display: "block", marginBottom: 6 }}>AUTO-ROTATE TTL</label>
                      <PillGroup options={[{label:"15M",value:15},{label:"30M",value:30},{label:"1H",value:60},{label:"24H",value:1440}]} active={ttl} onSelect={setTtl} layoutId="ttl-pill" />
                    </div>
                    <div>
                      <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, display: "block", marginBottom: 6 }}>BURN AFTER SCANS</label>
                      <PillGroup options={[{label:"×1",value:1},{label:"×3",value:3},{label:"×5",value:5},{label:"×50",value:50}]} active={burnLimit} onSelect={setBurnLimit} layoutId="burn-pill" />
                    </div>
                  </div>
                  <div>
                    <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, display: "block", marginBottom: 6 }}>QR MODE</label>
                    <PillGroup options={[{label:"DIRECT UPI SCAN",value:"B" as const},{label:"WEB SHIELD LINK",value:"A" as const}]} active={mode} onSelect={setMode} layoutId="mode-pill" />
                  </div>
                </motion.div>
              )}

              {activeTab === "split" && (
                <motion.div key="split" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FAST} style={{ padding: 24 }}>
                  <SectionHeader n="02" label="AMOUNT & BILL SPLITTER" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted }}>TOTAL BILL (₹)</label>
                      <input type="number" value={billTotal} onChange={(e) => setBillTotal(e.target.value)}
                        style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.text, fontFamily: "monospace", fontSize: 20, fontWeight: 700, padding: "10px 12px", outline: "none", width: "100%", boxSizing: "border-box" }}
                        onFocus={(e) => (e.currentTarget.style.borderColor = C.orange)}
                        onBlur={(e)  => (e.currentTarget.style.borderColor = C.border)} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted }}>SPLIT COUNT</label>
                      <div style={{ display: "flex", border: `1px solid ${C.border}`, background: C.bg }}>
                        {[2,3,4,5,6].map((n) => <SegBtn key={n} active={splitCount===n} onClick={() => setSplitCount(n)} layoutId="split-pill">{n}</SegBtn>)}
                        <SegBtn active={false} onClick={() => setSplitCount((c) => c+1)} layoutId="split-pill">+</SegBtn>
                      </div>
                    </div>
                  </div>
                  <div style={{ marginBottom: 24 }}>
                    <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, display: "block", marginBottom: 6 }}>TIP / SERVICE CHARGE</label>
                    <PillGroup options={[{label:"NO TIP",value:0},{label:"+5%",value:5},{label:"+10%",value:10},{label:"+15%",value:15}]} active={tipPercent} onSelect={setTipPercent} layoutId="tip-pill" />
                  </div>
                  <div style={{ border: `1px solid ${C.border}`, padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: C.bg }}>
                    <div>
                      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, marginBottom: 4 }}>EACH PERSON PAYS</div>
                      <motion.div key={perPersonAmount} initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={SPRING}
                        style={{ fontFamily: "monospace", fontWeight: 900, fontSize: 32, color: C.text }}>
                        ₹{perPersonAmount}
                      </motion.div>
                      <div style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, marginTop: 2 }}>LOCKS QR FOR {splitCount} SCANS</div>
                    </div>
                    <motion.button onClick={applySplitToQr} whileHover={{ opacity: 0.85 }} whileTap={{ scale: 0.96 }}
                      style={{ background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 700, fontSize: 10, letterSpacing: "0.1em", padding: "10px 20px", border: "none", cursor: "pointer" }}>
                      LOCK ₹{perPersonAmount} ON QR →
                    </motion.button>
                  </div>
                </motion.div>
              )}

              {activeTab === "personas" && (
                <motion.div key="personas" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FAST} style={{ padding: 24 }}>
                  <SectionHeader n="03" label="PERSONA VAULT" />
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
                    {personas.map((p, i) => (
                      <motion.div key={p.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: i * 0.04 }}
                        onClick={() => { setVpa(p.vpa); setAlias(p.alias); setActivePersonaId(p.id); setActiveTab("studio"); }}
                        style={{ border: `1px solid ${activePersonaId === p.id ? C.orange : C.border}`, padding: "12px 14px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", background: activePersonaId === p.id ? "#1a0a00" : C.bg, transition: "border-color .15s, background .15s" }}>
                        <div>
                          <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.orange, marginBottom: 3 }}>{p.label}</div>
                          <div style={{ fontFamily: "monospace", fontSize: 12, color: C.text, fontWeight: 700 }}>{p.alias}</div>
                          <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted }}>{p.vpa}</div>
                        </div>
                        {personas.length > 1 && (
                          <motion.button whileHover={{ color: C.orange }} onClick={(e) => { e.stopPropagation(); handleDeletePersona(p.id); }}
                            style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, background: "rgba(0, 0, 0, 0)", border: "none", cursor: "pointer", letterSpacing: "0.1em" }}>
                            REMOVE
                          </motion.button>
                        )}
                      </motion.div>
                    ))}
                  </div>
                  <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
                    <label style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, display: "block", marginBottom: 8 }}>
                      SAVE CURRENT ({alias} • {vpa}) AS NEW PERSONA
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input value={newPersonaLabel} onChange={(e) => setNewPersonaLabel(e.target.value)} placeholder="Tag (e.g. THRIFT STORE)"
                        style={{ flex: 1, background: C.bg, border: `1px solid ${C.border}`, color: C.text, fontFamily: "monospace", fontSize: 11, padding: "8px 10px", outline: "none" }}
                        onFocus={(e) => (e.currentTarget.style.borderColor = C.orange)}
                        onBlur={(e)  => (e.currentTarget.style.borderColor = C.border)} />
                      <motion.button onClick={handleSavePersona} whileHover={{ opacity: 0.85 }} whileTap={{ scale: 0.95 }}
                        style={{ background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 700, fontSize: 9, letterSpacing: "0.1em", padding: "8px 16px", border: "none", cursor: "pointer", whiteSpace: "nowrap" }}>
                        + SAVE
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === "creator" && (
                <motion.div key="creator" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FAST} style={{ padding: 24 }}>
                  <SectionHeader n="04" label="AUTHOR" />
                  <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
                    <motion.div whileHover={{ scale: 1.05 }} style={{ width: 48, height: 48, background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 900, fontSize: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>H</motion.div>
                    <div>
                      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.muted, marginBottom: 4 }}>CREATOR & ARCHITECT</div>
                      <div style={{ fontFamily: "monospace", fontSize: 14, color: C.text, fontWeight: 700 }}>Harsh (@codenameharsh07)</div>
                      <div style={{ fontFamily: "monospace", fontSize: 10, color: C.muted }}>Privacy-first fintech tools & full-stack experiences</div>
                    </div>
                  </div>
                  <p style={{ fontFamily: "monospace", fontSize: 11, color: C.muted, lineHeight: 1.7, marginBottom: 20 }}>
                    MaskPay was built to give you dynamic QR passes, auto-expiring links, and instant group split-bill generation. If you liked the experience, connect on LinkedIn or send kudos below!
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <motion.a href="https://www.linkedin.com/in/codenameharsh07/" target="_blank" rel="noopener noreferrer"
                      whileHover={{ opacity: 0.85 }} whileTap={{ scale: 0.98 }}
                      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: C.orange, color: C.bg, fontFamily: "monospace", fontWeight: 700, fontSize: 10, letterSpacing: "0.1em", padding: "12px 0", textDecoration: "none" }}>
                      CONNECT ON LINKEDIN ↗
                    </motion.a>
                    <motion.button onClick={() => { if (!kudosGiven) { setKudos((k) => k+1); setKudosGiven(true); } }}
                      whileHover={{ borderColor: C.text }} whileTap={{ scale: 0.98 }}
                      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: "rgba(0, 0, 0, 0)", border: `1px solid ${kudosGiven ? C.text : C.border}`, color: kudosGiven ? C.text : C.muted, fontFamily: "monospace", fontWeight: 700, fontSize: 10, letterSpacing: "0.1em", padding: "12px 0", cursor: "pointer" }}>
                      {kudosGiven ? "APPRECIATION SENT!" : "PRAISE THE AUTHOR"}
                      <span style={{ background: C.border, padding: "1px 7px", fontSize: 9 }}>{kudos}</span>
                    </motion.button>
                    <div style={{ border: `1px solid ${C.border}`, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", background: C.bg, marginTop: 4 }}>
                      <div>
                        <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "0.14em", color: C.text, marginBottom: 3 }}>DEMO TIP JAR PRESET</div>
                        <div style={{ fontFamily: "monospace", fontSize: 9, color: C.muted }}>Loads ₹99 coffee tip onto QR studio</div>
                      </div>
                      <motion.button whileTap={{ scale: 0.96 }}
                        onClick={() => { setVpa("6969@upi"); setAlias("Harsh (Creator Tip)"); setAmount("99"); setNote("Coffee for MaskPay Creator"); setActiveTab("studio"); }}
                        style={{ background: "rgba(0, 0, 0, 0)", border: `1px solid ${C.border}`, color: C.muted, fontFamily: "monospace", fontSize: 9, letterSpacing: "0.1em", padding: "6px 12px", cursor: "pointer", whiteSpace: "nowrap" }}>
                        LOAD ₹99 →
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              )}

            </AnimatePresence>
          </motion.div>

          {/* RIGHT — 3D QR card */}
          <QrCard
            revoked={revoked} qrDataUrl={qrDataUrl} alias={alias} maskedVpa={maskedVpa}
            amount={amount} note={note} mode={mode} burnLimit={burnLimit}
            secondsLeft={secondsLeft} token={token}
            onRotate={rotateToken} onDownload={handleDownloadPoster}
            onCopy={handleCopy} onSoundbox={speakSoundbox}
            onKill={() => setRevoked(true)}
            copied={copied}
          />

        </div>
      </main>

      {/* footer */}
      <footer style={{ borderTop: `1px solid ${C.border}`, padding: "12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, letterSpacing: "0.1em" }}>
          MASKPAY // CRAFTED BY{" "}
          <a href="https://www.linkedin.com/in/codenameharsh07/" target="_blank" rel="noopener noreferrer" style={{ color: C.text, textDecoration: "none" }}>
            HARSH (@CODENAMEHARSH07)
          </a>
        </span>
        <motion.button whileHover={{ color: C.text }} onClick={() => setActiveTab("creator")}
          style={{ fontFamily: "monospace", fontSize: 9, color: C.muted, background: "rgba(0, 0, 0, 0)", border: "none", cursor: "pointer", letterSpacing: "0.1em" }}>
          PRAISE AUTHOR
        </motion.button>
      </footer>
    </div>
  );
}
