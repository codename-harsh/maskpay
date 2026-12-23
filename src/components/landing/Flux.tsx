"use client";

import { useEffect, useRef } from "react";

const tau = Math.PI * 2;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const spark = (i: number) => (((Math.sin(i * 189.23) * 15492) % 1) + 1) % 1;

// A rotating QR tile in camera space. The two side faces get separate
// highlights so the tumbling pieces stay legible even on small screens.
function tile(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  a: number,
  hot: boolean,
) {
  c.save();
  c.translate(x, y);
  c.rotate(a * 0.63);
  const u = Math.abs(Math.sin(a)) * r,
    v = Math.abs(Math.cos(a)) * r;
  const h = r * 0.86;
  const face = (
    fill: string,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    dx: number,
    dy: number,
  ) => {
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(ax + bx, ay + by);
    c.lineTo(ax + bx + dx, ay + by + dy);
    c.lineTo(ax + dx, ay + dy);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = hot ? "#ffc974" : "#ffe3bcb3";
    c.lineWidth = 0.65;
    c.stroke();
  };
  face(
    hot ? "#ffe6a3" : "#ffefde",
    -u,
    -h / 2 + u * 0.38,
    u,
    -u * 0.55,
    v,
    v * 0.55,
  );
  face(hot ? "#ff6a00" : "#967257", -u, -h / 2 + u * 0.38, v, v * 0.55, 0, h);
  face(
    hot ? "#ac3101" : "#2e201a",
    v - u,
    -h / 2 + u * 0.38 + v * 0.55,
    u,
    -u * 0.55,
    0,
    h,
  );
  c.restore();
}

function painter(c: CanvasRenderingContext2D, compact: boolean) {
  // One cached bloom sprite for all the trails and sparks.
  const glow = document.createElement("canvas");
  glow.width = glow.height = 96;
  const g = glow.getContext("2d")!;
  const lamp = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  lamp.addColorStop(0, "#fff1ac");
  lamp.addColorStop(0.1, "#ff761bc7");
  lamp.addColorStop(0.36, "#ff4e005c");
  lamp.addColorStop(1, "#ff3c0000");
  g.fillStyle = lamp;
  g.fillRect(0, 0, 96, 96);
  const dust = Array.from({ length: compact ? 62 : 120 }, (_, i) => ({
    angle: i * 2.399963,
    offset: spark(i + 7),
    speed: 0.065 + spark(i + 22) * 0.13,
    size: spark(i + 39),
  }));
  function flare(x: number, y: number, r: number) {
    c.drawImage(glow, x - r, y - r, 2 * r, 2 * r);
  }
  return (time: number, p: number, hero: boolean) => {
    const phase = p - Math.floor(p);
    const energy = hero ? 0 : Math.sin(Math.PI * phase) ** 2;
    const explode = !hero && p > 1 && p < 2;
    const pulse = hero ? clamp(1 - time / 1.75) : energy;
    const spin = time * 0.77 + p * 2.9;
    c.clearRect(-570, -570, 1140, 1140);
    c.globalCompositeOperation = "lighter";

    // Tilted light paths around the pass. The far half goes behind the card.
    for (let j = 0; j < 3; j++) {
      const trail = spin * (1 + j * 0.17) + (tau * j) / 3;
      const slope = (j === 1 ? 0.39 : -0.34) + 0.24 * Math.sin(spin * 0.57 + j);
      const radius = 277 + j * 27 + energy * 44;
      const orbit = (a: number) => {
        const z = Math.sin(a);
        const x = (Math.cos(a) * radius) / (1 - z * 0.15);
        return { x, y: z * radius * 0.38 + slope * x + 42 * (j - 1), z };
      };
      let prev = orbit(trail);
      for (let k = 1; k <= 36; k++) {
        const q = orbit(trail - k * 0.057);
        if (q.z > 0 || Math.abs(q.x) > 181) {
          c.globalAlpha = (1 - k / 37) * (0.43 + 0.54 * pulse);
          c.beginPath();
          c.moveTo(prev.x, prev.y);
          c.lineTo(q.x, q.y);
          c.lineWidth = 1.6 + 2 * energy;
          c.strokeStyle = "#ff7723";
          c.stroke();
          c.globalAlpha *= 0.17;
          c.lineWidth = 8 + 5 * energy;
          c.stroke();
          if (k === 1) flare(q.x, q.y, 29 + energy * 32);
        }
        prev = q;
      }
    }
    // Depth-projected fragments. Scroll moves the entire field through the
    // camera. Revoke throws it outwards, renew draws it back to the QR.
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      const large = i % 5 === 0;
      const travel = explode ? 2 - p : p >= 2 ? p - 2 : p;
      const f = (d.offset + time * d.speed + travel * 0.73) % 1;
      const z = 1 - f;
      const a = d.angle + spin * (0.32 + d.size * 0.16) + z * 0.85;
      const r = 185 + z * z * 345 + 40 * d.size - 100 * energy;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.93;
      const size = (0.36 + z * z * 1.6) * (0.45 + d.size);
      const alpha =
        clamp(Math.min(f, 1 - f) * 7) * clamp((r - 158 + energy * 95) / 75);
      c.globalAlpha = alpha * (0.7 + pulse * 0.3);
      const len = (12 + pulse * 115) * (explode ? -1 : 1);
      if (!large || energy > 0.25) {
        c.strokeStyle = i % 3 ? "#ff6010" : "#ffc284";
        c.lineWidth = size * 0.89;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(
          x + Math.cos(a - 0.08) * len * z,
          y + Math.sin(a - 0.08) * len * z,
        );
        c.stroke();
      }
      flare(x, y, size * (large ? 23 : 6));
      if (large) {
        c.globalCompositeOperation = "source-over";
        tile(
          c,
          x,
          y,
          size * (6 + 6 * pulse),
          a + time * 1.55 + z * 7,
          i % 3 !== 0,
        );
        c.globalCompositeOperation = "lighter";
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  };
}

export default function Flux({ hero = false }: { hero?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion:reduce)");
    const compact = matchMedia("(max-width:760px)").matches;
    const device = navigator as Navigator & { deviceMemory?: number };
    if ((device.deviceMemory ?? 8) <= 2 || navigator.hardwareConcurrency <= 2)
      return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const intro = document.querySelector("dialog.intro");
    const view = canvas.closest<HTMLElement>(".story-view");
    const side = compact ? 620 : 1080;
    canvas.width = canvas.height = side;
    ctx.setTransform(side / 1140, 0, 0, side / 1140, side / 2, side / 2);
    const paint = painter(ctx, compact);
    let raf = 0,
      last = 0,
      time = 0,
      visible = false;
    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      if (now - last < (compact ? 32 : 22)) return;
      time += Math.min(0.06, (now - last) / 1000);
      last = now;
      paint(
        time,
        Number(view?.style.getPropertyValue("--progress") || 0) * 3,
        hero,
      );
    }
    function sync() {
      cancelAnimationFrame(raf);
      const active =
        visible &&
        !reduced.matches &&
        !root.hasAttribute("data-paused") &&
        !intro?.hasAttribute("open") &&
        !document.hidden;
      canvas.hidden = !active;
      if (active) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    intersection.observe(canvas.parentElement!);
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-paused"],
    });
    if (intro)
      observer.observe(intro, { attributes: true, attributeFilter: ["open"] });
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(raf);
      intersection.disconnect();
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [hero]);
  return <canvas hidden aria-hidden className="flux" ref={ref} />;
}
