"use client";
import { useEffect, useRef } from "react";

// A single burst driven by elapsed time, independent of React updates and frame rate.
export default function Burn({
  active,
  onDone,
}: {
  active: boolean;
  onDone?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  useEffect(() => {
    if (!active) return;
    const cv = canvas.current,
      ctx = cv?.getContext("2d");
    if (!cv || !ctx || matchMedia("(prefers-reduced-motion:reduce)").matches) {
      onDoneRef.current?.();
      return;
    }
    cv.width = 960;
    cv.height = 960;
    const size = 32;
    const particles = Array.from({ length: size * size }, (_, i) => {
      const x = i % size,
        y = Math.floor(i / size);
      return {
        x: 240 + 15 * x,
        y: 240 + 15 * y,
        delay: (x + size - y) * 7 + Math.random() * 95,
        vx: Math.random() * 210 - 105,
        vy: -80 - Math.random() * 390,
        life: 260 + Math.random() * 490,
      };
    });
    let frame = 0;
    const start = performance.now();
    function run(now: number) {
      const elapsed = now - start;
      ctx!.clearRect(0, 0, 960, 960);
      for (const p of particles) {
        const t = elapsed - p.delay;
        if (t < 0 || t >= p.life) continue;
        const f = t / p.life,
          seconds = t / 1000;
        ctx!.globalAlpha = 1 - f * f;
        ctx!.fillStyle = f < 0.15 ? "#fff1c4" : f < 0.4 ? "#ffac30" : "#ff4d00";
        const w = 15 * (1 - f);
        ctx!.fillRect(
          p.x + p.vx * seconds,
          p.y + p.vy * seconds + 160 * seconds * seconds,
          w,
          w,
        );
      }
      if (elapsed < 1320) frame = requestAnimationFrame(run);
      else {
        ctx!.clearRect(0, 0, 960, 960);
        onDoneRef.current?.();
      }
    }
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return active ? <canvas ref={canvas} className="burn" aria-hidden /> : null;
}
