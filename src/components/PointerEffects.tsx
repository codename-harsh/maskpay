"use client";

import { useEffect, useRef } from "react";

export function PointerEffects() {
  const trail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = trail.current!;
    const dots = Array.from(root.children) as HTMLElement[];
    const preference = matchMedia(
      "(pointer:fine) and (prefers-reduced-motion:no-preference)",
    );
    let tx = 0,
      ty = 0,
      x = 0,
      y = 0,
      frame = 0,
      last = 0;
    const points = dots.map(() => ({ x: 0, y: 0 }));
    function draw(now: number) {
      frame = 0;
      const age = now - last;
      const on =
        preference.matches &&
        !document.documentElement.hasAttribute("data-paused");
      const fade = on ? Math.max(0, 1 - age / 300) : 0;
      let px = tx,
        py = ty;
      points.forEach((pt, i) => {
        pt.x += (px - pt.x) * 0.47;
        pt.y += (py - pt.y) * 0.47;
        px = pt.x;
        py = pt.y;
        dots[i].style.transform =
          "translate3d(" +
          px +
          "px," +
          py +
          "px,0) scale(" +
          (1 - i / dots.length) +
          ")";
      });
      root.style.opacity = String(fade);
      x += (tx - x) * 0.085;
      y += (ty - y) * 0.085;
      const stage = document.getElementById("perspective");
      if (stage && on && innerWidth > 860) {
        stage.style.setProperty("--mx", String((2 * x) / innerWidth - 1));
        stage.style.setProperty("--my", String((2 * y) / innerHeight - 1));
      }
      if (on && (fade || Math.abs(tx - x) + Math.abs(ty - y) > 0.3))
        frame = requestAnimationFrame(draw);
    }
    function move(e: PointerEvent) {
      if (
        !preference.matches ||
        e.pointerType !== "mouse" ||
        document.documentElement.hasAttribute("data-paused")
      )
        return;
      tx = e.clientX;
      ty = e.clientY;
      if (!frame) {
        points.forEach((p) => {
          p.x = tx;
          p.y = ty;
        });
        if (!last) {
          x = innerWidth / 2;
          y = innerHeight / 2;
        }
        frame = requestAnimationFrame(draw);
      }
      last = performance.now();
      const button = (e.target as Element)?.closest<HTMLElement>(".btn, .features article");
      if (button) {
        const rect = button.getBoundingClientRect();
        if(button.tagName==="ARTICLE"){
          button.style.setProperty("--pitch",((.5-(ty-rect.y)/rect.height)*7)+"deg");
          button.style.setProperty("--turn",(((tx-rect.x)/rect.width-.5)*9)+"deg");
        }
        button.style.setProperty(
          "--sy",
          ((ty - rect.y) / rect.height) * 100 + "%",
        );
        button.style.setProperty(
          "--shine",
          ((tx - rect.x) / rect.width) * 100 + "%",
        );
      }
    }
    window.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
    };
  }, []);
  return (
    <div ref={trail} className="trail" aria-hidden>
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
