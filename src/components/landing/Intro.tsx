"use client";

import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { RotateCcw, SkipForward, ShieldCheck } from "lucide-react";
import { Mark } from "../Brand";
import "./intro.css";

const Movie = lazy(() => import("./VaultScene"));
const seenKey = "maskpay_vault_seen";
const duration = 3880;
export type Shot = {
  seconds: number;
  x: number;
  y: number;
  width: number;
  height: number;
};
const initial: Shot = { seconds: 0, x: 0, y: 0, width: 0, height: 0 };

function lightweight() {
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return (
    device.connection?.saveData ||
    (device.deviceMemory ?? 8) <= 2 ||
    (navigator.hardwareConcurrency || 8) <= 2 ||
    typeof WebGL2RenderingContext === "undefined"
  );
}
class GraphicsBoundary extends Component<{
  children: ReactNode;
  fail: () => void;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function Intro({
  pattern,
  children,
}: {
  pattern: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<
    "closed" | "loading" | "3d" | "light" | "buffering" | "film"
  >("closed");
  const shot = useRef({ ...initial });
  const fallback = () =>
    setMode((prev) => (prev === "closed" ? "closed" : "light"));
  function play() {
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !panel.current ||
      panel.current.open
    )
      return;
    shot.current = { ...initial };
    panel.current.closest(".hero")?.setAttribute("data-intro", "");
    panel.current.removeAttribute("style");
    panel.current.showModal();
    // On narrow screens play a render of the same scene without downloading Three.
    setMode(
      lightweight() ? "light" : innerWidth <= 760 ? "buffering" : "loading",
    );
    try {
      localStorage.setItem(seenKey, "1");
    } catch {
      /* Storage is optional. */
    }
  }
  useEffect(() => {
    const dlg = panel.current!;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (preference.matches) dlg.close();
    };
    preference.addEventListener("change", stop);
    let seen = false;
    try {
      seen = localStorage.getItem(seenKey) === "1";
    } catch {}
    const frame = requestAnimationFrame(() => {
      if (
        !seen &&
        !location.hash &&
        window.scrollY < 10 &&
        document.activeElement === document.body
      )
        play();
    });
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener("change", stop);
    };
  }, []);
  useEffect(() => {
    if (mode === "closed") return;
    const dlg = panel.current!;
    const hero = dlg.closest<HTMLElement>(".hero")!;
    const hall = hero.querySelector<HTMLElement>(".vault-hall")!;
    const qr = hero.querySelector<HTMLElement>(".pattern>svg")!;
    let offsetX = 0,
      offsetY = 0,
      zoom = 1;
    function measure() {
      const bounds = hero.getBoundingClientRect();
      offsetX = innerWidth * 0.5 - bounds.left - hall.offsetLeft;
      offsetY = innerHeight * 0.43 - bounds.top - hall.offsetTop;
      zoom =
        Math.min(innerHeight * 1.04, innerWidth * 1.59) / hall.offsetHeight;
      const box = qr.getBoundingClientRect();
      Object.assign(shot.current, {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        width: qr.clientWidth,
        height: box.height,
      });
    }
    function positionHall(progress: number) {
      hall.style.transform = `translate3d(${offsetX * (1 - progress)}px,${offsetY * (1 - progress)}px,0) scale(${zoom + (1 - zoom) * progress})`;
    }
    measure();
    positionHall(0);
    if (mode === "loading" || mode === "buffering") {
      const timeout = setTimeout(
        () => setMode((prev) => (prev === mode ? "light" : prev)),
        mode === "buffering" ? 1450 : 2200,
      );
      return () => {
        clearTimeout(timeout);
        hall.style.removeProperty("transform");
      };
    }
    window.addEventListener("resize", measure);
    const id = dlg.querySelector("output")!;
    const label = dlg.querySelector("small")!;
    const card = dlg.querySelector<HTMLElement>(".miniature")!;
    const video = dlg.querySelector("video");
    const start = performance.now() - (video?.currentTime ?? 0) * 1000;
    let frame = 0;
    function draw(now: number) {
      if (!dlg.open) return;
      const elapsed = Math.max(now - start, 0);
      const t = elapsed / 1000;
      shot.current.seconds = t;
      const hide = Math.min(6, Math.max(0, Math.floor((t - 1.8) * 18)));
      const text = "•".repeat(hide) + "sample".slice(hide) + "@upi";
      if (id.textContent !== text) id.textContent = text;
      const caption =
        t < 1.8 ? "Your UPI ID" : t < 2.14 ? "Masking ID" : "ID masked";
      if (label.textContent !== caption) label.textContent = caption;
      const blend = (a: number, b: number) => {
        const n = Math.max(0, Math.min(1, (t - a) / (b - a)));
        return n * n * (3 - 2 * n);
      };
      const reveal = blend(2.89, 3.58);
      positionHall(blend(2.78, 3.56));
      hero.style.setProperty("--unveil", String(blend(3.05, 3.7)));
      hero.style.setProperty("--dock", String(blend(3.43, 3.72)));
      dlg.style.setProperty("--controls", String(1 - blend(2.7, 2.96)));
      dlg.style.setProperty(
        "--caption",
        String(blend(0.48, 0.96) * (1 - blend(2.72, 3.16))),
      );
      dlg.style.setProperty("--expose", String(1 - reveal));
      dlg.style.setProperty(
        "--hit",
        String(Math.max(0, 1 - Math.abs(t - 1.88) * 3.35)),
      );
      dlg.style.setProperty("--fade", String(1 - blend(3.61, 3.69)));
      dlg.style.setProperty("--progress", String(elapsed / duration));
      if (mode === "light" || mode === "film") {
        const target = shot.current;
        const scale =
          1 +
          reveal *
            ((target.width / card.offsetWidth) * (video ? 1.74 : 1.16) - 1);
        card.style.transform =
          (video
            ? "translate(-50%,-43%) translate("
            : "translate(-50%,-50%) translate(") +
          reveal * (target.x - innerWidth / 2) +
          "px," +
          reveal * (target.y - innerHeight * 0.43) +
          "px) scale(" +
          scale +
          ")";
      }
      if (elapsed >= duration) dlg.close();
      else frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      hero.style.removeProperty("--dock");
      hero.style.removeProperty("--unveil");
      hall.style.removeProperty("transform");
      window.removeEventListener("resize", measure);
    };
  }, [mode]);
  return (
    <>
      <button className="replay" aria-label="Replay intro" onClick={play}>
        <RotateCcw size={15} />
        <span>Replay intro</span>
      </button>
      <dialog
        className="intro"
        ref={panel}
        aria-label="MaskPay turns a UPI QR into a masked pass"
        onClose={() => setMode("closed")}
        data-mode={mode}
      >
        <div className="vault-sky" aria-hidden />
        <div className="vault-view" aria-hidden>
          {(mode === "3d" || mode === "loading") && (
            <GraphicsBoundary fail={fallback}>
              <Suspense fallback={null}>
                <Movie
                  pattern={pattern}
                  shot={shot}
                  ready={() =>
                    setMode((prev) => (prev === "loading" ? "3d" : prev))
                  }
                  fail={fallback}
                />
              </Suspense>
            </GraphicsBoundary>
          )}
          {(mode === "loading" || mode === "buffering") && (
            <span className="opening-mark">
              <Mark />
            </span>
          )}
          <div className="miniature">
            {(mode === "film" || mode === "buffering") && (
              <video
                muted
                autoPlay
                playsInline
                disablePictureInPicture
                src="/vault-mobile.mp4"
                onError={fallback}
                onPlaying={() =>
                  setMode((prev) => (prev === "buffering" ? "film" : prev))
                }
              />
            )}
            {mode === "light" && (
              <>
                <div>{children}</div>
                <ShieldCheck />
              </>
            )}
          </div>
        </div>
        <div className="intro-top wrap">
          <span className="brand">
            <Mark />
            MaskPay
          </span>
          <button onClick={() => panel.current?.close()}>
            Skip intro <SkipForward size={14} />
          </button>
        </div>
        <div className="intro-caption" aria-hidden>
          <small>Your UPI ID</small>
          <output aria-live="off">sample@upi</output>
        </div>
        <div className="intro-track" aria-hidden>
          <i />
        </div>
      </dialog>
    </>
  );
}
