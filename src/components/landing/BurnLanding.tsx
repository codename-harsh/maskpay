"use client";
import Link from "next/link";
// MaskPay burn-landing — Hardware Vault edition.
// Zero extra dependencies (React only). Works in Next.js App Router.
// 3D mouse-tracked perspective tilt on canvas stage + parallax HUD badges.
import { useEffect, useRef } from "react";
import "./burn-landing.css";

type Props = {
  /** Where the CTA buttons go. Default: /dashboard */
  dashboardHref?: string;
  /** Set false if the app renders its own navbar on this route. */
  showNav?: boolean;
};

type RGB = [number, number, number];

export default function BurnLanding({
  dashboardHref = "/dashboard",
  showNav = true,
}: Props) {
  const rootRef  = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cvRef    = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null); // .bl-stage-inner for 3D tilt

  useEffect(() => {
    const root  = rootRef.current;
    const tr    = trackRef.current;
    const cv    = cvRef.current;
    const stage = stageRef.current;
    if (!root || !tr || !cv || !stage) return;
    const cx = cv.getContext("2d");
    if (!cx) return;

    const cvStage = cv.parentElement as HTMLElement; // .bl-stick
    const tx   = Array.from(root.querySelectorAll<HTMLElement>(".bl-tx"));
    const rail = Array.from(root.querySelectorAll<HTMLElement>(".bl-rail span"));
    const n    = 29;
    const RM   = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = () => window.innerWidth < 860;

    /* ── seeded PRNG ── */
    const rng = (seed: number) => {
      let a = seed;
      return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    /* ── finder pattern ── */
    const fin = (x: number, y: number): number => {
      const pats: [number, number][] = [[0, 0], [n - 7, 0], [0, n - 7]];
      for (let k = 0; k < 3; k++) {
        const dx = x - pats[k][0], dy = y - pats[k][1];
        if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) {
          if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return 0;
          return dx === 0 || dy === 0 || dx === 6 || dy === 6 ||
            (dx > 1 && dx < 5 && dy > 1 && dy < 5) ? 1 : 0;
        }
      }
      return -1;
    };

    const mk = (seed: number) => {
      const r = rng(seed), a: number[] = [];
      for (let i = 0; i < n * n; i++) {
        const f = fin(i % n, Math.floor(i / n));
        a.push(f >= 0 ? f : r() > 0.5 ? 1 : 0);
      }
      return a;
    };

    const A = mk(7), B = mk(21), C = mk(99);
    const hr = rng(5), H: number[][] = [];
    for (let i = 0; i < n * n; i++) H.push([hr(), hr(), hr()]);

    /* ── Hardware Vault palette — matches CSS tokens ── */
    const BONE: RGB = [244, 244, 245];  // #F4F4F5 off-white
    const MT:   RGB = [0,   229, 153];  // #00E599 phosphor mint
    const EM:   RGB = [255, 77,  0];    // #FF4D00 signal orange
    const ASH:  RGB = [35,  35,  41];   // #232329 hairline/ash
    const AM:   RGB = [255, 140, 66];   // #FF8C42 amber bridge

    const cl  = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const lp  = (a: RGB, b: RGB, t: number): RGB => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    const rgb = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    const gc  = (p: number): RGB =>
      p < 0.5
        ? lp(AM, MT,  cl((p - 0.22) / 0.22))
        : p < 0.8
        ? lp(MT, EM,  cl((p - 0.5)  / 0.2))
        : lp(EM, MT,  cl((p - 0.8)  / 0.12));

    let W = 0, Hh = 0, dpr = 1, S = 0, qx = 0, qy = 0;
    let tp = 0, sp = 0;
    let mx = -999, my = -999, vis = true, raf = 0;
    const R = 110;

    /* ── 3D tilt state (smoothed) ── */
    let tiltX = 0, tiltY = 0, curTX = 0, curTY = 0;
    const MAX_TILT = 6; // degrees

    /* ── sizing ── */
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth; Hh = cv.clientHeight;
      cv.width = W * dpr; cv.height = Hh * dpr;
      const M = W < 860;
      S  = M ? Math.min(W * 0.78, Hh * 0.42) : Math.min(Hh * 0.6, W * 0.4);
      qx = M ? W / 2 - S / 2 : W * 0.7 - S / 2;
      qy = M ? Hh * 0.13 : Hh / 2 - S / 2 + 10;
    };

    const onScroll = () => {
      const r = tr.getBoundingClientRect();
      vis = r.bottom > 0 && r.top < window.innerHeight;
      tp  = cl(-r.top / (r.height - window.innerHeight));
    };

    const onResize = () => { size(); onScroll(); };

    /* ── pointer for canvas ripple ── */
    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;

      /* 3D tilt from pointer position relative to viewport centre */
      if (!isMobile() && !RM) {
        const vw = window.innerWidth, vh = window.innerHeight;
        tiltY =  ((e.clientX / vw) - 0.5) * MAX_TILT * 2;
        tiltX = -((e.clientY / vh) - 0.5) * MAX_TILT * 2;
      }
    };
    const onLeave = () => { mx = my = -999; tiltX = 0; tiltY = 0; };

    /* ── canvas draw ── */
    const draw = (p: number) => {
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, W, Hh);

      const g  = gc(p);
      const gr = cx.createRadialGradient(qx + S / 2, qy + S / 2, 0, qx + S / 2, qy + S / 2, S * 0.95);
      const gs = `${g[0] | 0},${g[1] | 0},${g[2] | 0}`;
      gr.addColorStop(0, `rgba(${gs},.17)`);
      gr.addColorStop(1, `rgba(${gs},0)`);
      cx.fillStyle = gr; cx.fillRect(0, 0, W, Hh);

      const s  = cl((p - 0.25) / 0.22);
      const q  = cl((p - 0.52) / 0.26);
      const r  = cl((p - 0.80) / 0.16);
      const ms = S / n;

      for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
        const i = gy * n + gx, h = H[i];
        let x = qx + gx * ms, y = qy + gy * ms;
        let col: RGB = BONE, al = 1, on: number;

        if (p < 0.52) {
          const se = gy / n < s;
          on  = se ? B[i] : A[i];
          col = se ? MT : BONE;
        } else if (p < 0.8) {
          on  = B[i]; col = MT;
          const bt = (((gx + n - 1 - gy) / (2 * (n - 1))) * 0.6 + h[0] * 0.4) * 0.75;
          const l  = (q - bt) / 0.25;
          if (l > 0) {
            if (l < 0.35) col = lp(MT, EM, l / 0.35);
            else {
              const t = Math.min(1, (l - 0.35) / 0.65);
              col = lp(EM, ASH, t);
              y  -= t * t * (50 + h[1] * 170);
              x  += (h[2] - 0.5) * t * 90;
              al  = 1 - t;
            }
          }
        } else {
          on = C[i];
          let e = cl(r * 1.5 - h[0] * 0.5);
          e = 1 - Math.pow(1 - e, 3);
          x  += (h[1] - 0.5) * (1 - e) * 260;
          y  -= (1 - e) * (40 + h[2] * 220);
          al  = e; col = lp(EM, BONE, e);
        }

        if (!on || al < 0.02) continue;

        if (!RM) {
          const dx = x + ms / 2 - mx, dy = y + ms / 2 - my;
          const d  = Math.sqrt(dx * dx + dy * dy);
          if (d < R && d > 0.1) {
            const f = 1 - d / R;
            x += (dx / d) * f * f * 36;
            y += (dy / d) * f * f * 36;
          }
        }

        cx.globalAlpha = al;
        cx.fillStyle   = rgb(col);
        cx.fillRect(x + ms * 0.08, y + ms * 0.08, ms * 0.84, ms * 0.84);
      }

      cx.globalAlpha = 1;

      /* phosphor mint scanline */
      if (s > 0 && s < 1 && p < 0.52) {
        cx.fillStyle   = "rgba(0,229,153,.9)";
        cx.shadowColor = "#00E599";
        cx.shadowBlur  = 18;
        cx.fillRect(qx - 14, qy + s * S, S + 28, 2);
        cx.shadowBlur  = 0;
      }
    };

    /* ── HUD text panels ── */
    const WN = [[-0.1, 0.22], [0.27, 0.47], [0.52, 0.77], [0.83, 1.1]];
    const ui = (p: number) => {
      const mob = isMobile();
      for (let k = 0; k < 4; k++) {
        const v  = cl(Math.min((p - WN[k][0]) / 0.035, (WN[k][1] - p) / 0.035));
        const el = tx[k]; if (!el) continue;
        el.style.opacity = String(v);

        /* base translateY + subtle Z-parallax on the .bl-mo chips */
        const baseY = mob ? `${(1 - v) * 24}px` : `calc(${(1 - v) * 24 - 50}%)`;
        el.style.transform    = mob ? `translateY(${baseY})` : `translateY(${baseY})`;
        el.style.pointerEvents = v > 0.6 ? "auto" : "none";
      }
      const a = p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.8 ? 2 : 3;
      rail.forEach((el, j) => { el.className = j === a ? "on" : ""; });
    };

    /* ── RAF loop ── */
    const loop = () => {
      sp = RM ? tp : sp + (tp - sp) * 0.12;

      /* smooth 3D tilt */
      if (!isMobile() && !RM) {
        curTX += (tiltX - curTX) * 0.08;
        curTY += (tiltY - curTY) * 0.08;
        stage.style.transform =
          `rotateX(${curTX.toFixed(3)}deg) rotateY(${curTY.toFixed(3)}deg)`;
      }

      if (vis) { draw(sp); ui(sp); }
      raf = requestAnimationFrame(loop);
    };

    size(); onScroll(); sp = tp;
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    cvStage.addEventListener("pointermove", onMove);
    cvStage.addEventListener("pointerleave", onLeave);
    loop();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      cvStage.removeEventListener("pointermove", onMove);
      cvStage.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div className="bl" ref={rootRef}>
      {showNav && (
        <nav className="bl-nav">
          <a className="bl-logo" href="#bl-track">MASKPAY</a>
          <Link className="bl-pill" href={dashboardHref}>Open Studio</Link>
        </nav>
      )}

      <div id="bl-track" className="bl-track" ref={trackRef}>
        {/*
          .bl-stage-wrap adds perspective so the .bl-stage-inner can tilt in 3D.
          The canvas and HUD text sit inside this 3D space.
          IMPORTANT: .bl-stick must NOT have overflow:hidden removed here —
          it's already set in CSS. The perspective wrapper is a sibling.
        */}
        <div className="bl-stick">
          {/* perspective wrapper */}
          <div className="bl-stage-wrap">
            <div className="bl-stage-inner" ref={stageRef}>
              <canvas className="bl-cv" ref={cvRef} aria-hidden="true" />
              <div className="bl-tx">
                <h2>Your payment QR is less private than it looks.</h2>
                <p>A standard UPI QR carries your payment address, and often your mobile number. Anyone who scans it, or keeps a screenshot, keeps that too.</p>
                <span className="bl-mo m1">exposed: 9876543210@upi</span>
              </div>
              <div className="bl-tx">
                <h2>Sealed before it is shared.</h2>
                <p>MaskPay encrypts your UPI ID into an AES-256-GCM token. The QR holds ciphertext, never your number.</p>
                <span className="bl-mo m2">token: 7f3a9c…e41b</span>
              </div>
              <div className="bl-tx">
                <h2>Then it burns.</h2>
                <p>Set an expiry from 15 minutes to 24 hours, or a scan limit from 1 to 50. When either runs out, the pass stops working.</p>
                <span className="bl-mo m3">status: expired after 3 scans</span>
              </div>
              <div className="bl-tx">
                <h2>A fresh pass for every payment.</h2>
                <p>Create one in under a minute, share it, and let it expire on its own.</p>
                <Link className="bl-btn" href={dashboardHref}>Open MaskPay Studio</Link>
              </div>
              <div className="bl-rail">
                <span>Exposed</span><span>Sealed</span><span>Burned</span><span>Renewed</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <section className="bl-facts">
        <div data-n="01">
          <h3>Sealed, not hidden</h3>
          <p>Your UPI ID is wrapped in an AES-256-GCM token before a pass is ever shown.</p>
        </div>
        <div data-n="02">
          <h3>Rules on every pass</h3>
          <p>Expiry timer, scan limit, locked amount and a payment note, all set per pass.</p>
        </div>
        <div data-n="03">
          <h3>Made for groups too</h3>
          <p>Split bills and squad pools, with separate personal and freelance personas.</p>
        </div>
      </section>

      <section className="bl-end">
        <h2>Get paid without handing out your number.</h2>
        <Link className="bl-btn" href={dashboardHref}>Open MaskPay Studio</Link>
      </section>

      <footer className="bl-foot">
        <span>MASKPAY // BUILT BY <a href="https://www.linkedin.com/in/codenameharsh07/">HARSH</a></span>
        <Link href={dashboardHref}>OPEN DASHBOARD →</Link>
      </footer>
    </div>
  );
}
