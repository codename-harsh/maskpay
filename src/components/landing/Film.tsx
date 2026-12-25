"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useMotion } from "@/lib/motion";
import type { Board } from "./board";
import type { Codes } from "./codes";

/** One board, one camera path. Scroll position alone decides every frame. */
export default function Film({
  codes,
  children,
}: {
  codes: Codes;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useMotion();

  useEffect(() => {
    const film = root.current!;
    let stopped = false;
    let cleanup = () => {};
    let board: Board | undefined;

    async function start() {
      const { createBoard, lastStop } = await import("./board");
      if (stopped) return;
      try {
        board = createBoard(
          canvas.current!,
          codes,
          () => film.removeAttribute("data-ready"),
          (amount) => film.style.setProperty("--veil", amount.toFixed(3)),
        );
      } catch {
        return; // No WebGL. The still image stays.
      }
      const texts = Array.from(
        film.querySelectorAll<HTMLElement>(".stop-text"),
      );
      let anchors: number[] = [];
      // The scroll position at which each stop's text is settled on screen.
      function measure() {
        const start = film.getBoundingClientRect().top + scrollY;
        const end = start + film.offsetHeight - innerHeight;
        anchors = texts.map((text, i) => {
          if (i === 0) return start;
          if (i === lastStop) return end;
          const box = text.getBoundingClientRect();
          const low =
            getComputedStyle(text.parentElement!).alignItems !== "center";
          return low
            ? box.bottom + scrollY - innerHeight * 0.93
            : box.top + box.height / 2 + scrollY - innerHeight / 2;
        });
      }
      const progress = () => {
        const next = anchors.findIndex((y) => y > scrollY);
        if (next < 0) return lastStop;
        if (next === 0) return 0;
        const from = anchors[next - 1];
        return next - 1 + (scrollY - from) / (anchors[next] - from);
      };
      measure();
      const show = () => film.setAttribute("data-ready", "");
      if (!motion) {
        const jump = () => board?.seek(Math.round(progress()));
        jump();
        requestAnimationFrame(show);
        const settle = () => {
          measure();
          jump();
        };
        window.addEventListener("scroll", jump, { passive: true });
        window.addEventListener("resize", settle);
        cleanup = () => {
          window.removeEventListener("scroll", jump);
          window.removeEventListener("resize", settle);
        };
        return;
      }
      board.seek(progress());
      if (progress() < 0.1) board.open();
      requestAnimationFrame(show);

      const [{ gsap }, { ScrollTrigger }, { SplitText }, { default: Lenis }] =
        await Promise.all([
          import("gsap"),
          import("gsap/ScrollTrigger"),
          import("gsap/SplitText"),
          import("lenis"),
          document.fonts.ready,
        ]);
      if (stopped) return;
      gsap.registerPlugin(ScrollTrigger, SplitText);
      const lenis = new Lenis({ anchors: true, lerp: 0.12 });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const state = { p: progress() };
      const context = gsap.context(() => {
        const glide = gsap.quickTo(state, "p", {
          duration: 0.35,
          ease: "power2.out",
          onUpdate: () => board?.seek(state.p),
        });
        ScrollTrigger.create({
          trigger: film,
          start: "top top",
          end: "bottom bottom",
          onRefresh: () => {
            measure();
            glide(progress());
          },
          onUpdate: () => glide(progress()),
        });
        // Lines, not letters: splitting letters breaks Hindi conjuncts.
        gsap.utils
          .toArray<HTMLElement>(".stop:not(:first-child) h2")
          .forEach((title) =>
            SplitText.create(title, {
              type: "lines",
              mask: "lines",
              linesClass: "line",
              autoSplit: true,
              onSplit: (split) =>
                gsap.from(split.lines, {
                  yPercent: 105,
                  duration: 0.7,
                  stagger: 0.07,
                  ease: "power3.out",
                  scrollTrigger: {
                    trigger: title,
                    start: "top 82%",
                    toggleActions: "play none none reverse",
                  },
                }),
            }),
          );
      }, film);
      const tilt = (e: PointerEvent) => {
        if (e.pointerType === "mouse")
          board?.tilt(
            (2 * e.clientX) / innerWidth - 1,
            (2 * e.clientY) / innerHeight - 1,
          );
      };
      window.addEventListener("pointermove", tilt, { passive: true });
      cleanup = () => {
        window.removeEventListener("pointermove", tilt);
        context.revert();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    }
    // Text and the still image paint first. The scene follows.
    // Safari has no requestIdleCallback.
    const lazy = typeof requestIdleCallback === "function";
    const idle = lazy
      ? requestIdleCallback(() => void start(), { timeout: 1200 })
      : Number(setTimeout(() => void start(), 200));
    return () => {
      stopped = true;
      if (lazy) cancelIdleCallback(idle);
      else clearTimeout(idle);
      cleanup();
      board?.dispose();
      film.removeAttribute("data-ready");
    };
  }, [motion, codes]);

  return (
    <div className="film" ref={root}>
      <div className="stage" aria-hidden>
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/board-tall.webp" />
          {/* Art-directed still under the canvas, so a plain picture element. */}
          <img src="/board-wide.webp" alt="" fetchPriority="high" />
        </picture>
        {/* A lost or disposed WebGL context cannot be reused, so remount it. */}
        <canvas ref={canvas} key={String(motion)} />
      </div>
      <div className="stops">{children}</div>
    </div>
  );
}
