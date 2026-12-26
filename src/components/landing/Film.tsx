"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useMotion } from "@/lib/motion";
import type { Board } from "./board";
import type { Codes } from "./codes";

/** How far the camera drifts, in stops, on each side of a hold. */
const DRIFT = 0.12;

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
  const shade = useRef<HTMLDivElement>(null);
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
          (amount) => {
            // Opacity on one element. A CSS variable here would restyle all the
            // text on every frame.
            const next = amount.toFixed(2);
            if (shade.current!.style.opacity !== next)
              shade.current!.style.opacity = next;
          },
          motion,
        );
      } catch {
        return; // No WebGL or no GPU. The still image stays.
      }
      // Each stop holds its text still for a while, then hands over to the
      // next. The camera keeps drifting through a hold, so nothing freezes.
      const sections = Array.from(film.querySelectorAll<HTMLElement>(".stop"));
      let holds: [from: number, to: number][] = [];
      function measure() {
        holds = sections.map((section) => {
          const top = section.getBoundingClientRect().top + scrollY;
          return [top, top + section.offsetHeight - innerHeight];
        });
      }
      const progress = () => {
        const i = holds.findIndex(([, to]) => scrollY <= to);
        if (i < 0) return lastStop;
        const [from, to] = holds[i];
        if (scrollY >= from) {
          const part = to > from ? (scrollY - from) / (to - from) : 0.5;
          if (i === 0) return part * DRIFT;
          if (i === lastStop) return i - DRIFT * (1 - part);
          return i + (part - 0.5) * 2 * DRIFT;
        }
        const left = holds[i - 1]?.[1] ?? 0;
        const part = (scrollY - left) / (from - left);
        return i - 1 + DRIFT + part * (1 - 2 * DRIFT);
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
      const lenis = new Lenis({ anchors: true, lerp: 0.085 });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const state = { p: progress() };
      const context = gsap.context(() => {
        const glide = gsap.quickTo(state, "p", {
          duration: 0.55,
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
        const split = (
          title: Element,
          animate: (lines: Element[]) => gsap.core.Animation,
        ) =>
          SplitText.create(title, {
            type: "lines",
            mask: "lines",
            linesClass: "line",
            autoSplit: true,
            onSplit: (made) => animate(made.lines),
          });
        // One timeline per stop, measured in hundredths of a screen, so text
        // enters, holds and leaves with the scroll in both directions.
        sections.forEach((section, i) => {
          const rest = section.querySelectorAll(".stop-text > :not(h1, h2)");
          split(section.querySelector("h1, h2")!, (lines) => {
            const last = i === lastStop;
            const tall = (section.offsetHeight / innerHeight) * 100;
            const line = gsap.timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: section,
                start: i ? "top 45%" : "top top",
                end: last ? "top top" : "bottom 60%",
                scrub: true,
              },
            });
            if (i)
              line
                .fromTo(
                  lines,
                  { yPercent: 115 },
                  { yPercent: 0, duration: 30, stagger: 6, ease: "power2.out" },
                  0,
                )
                .fromTo(
                  rest,
                  { y: 50, autoAlpha: 0 },
                  { y: 0, autoAlpha: 1, duration: 24, stagger: 4 },
                  16,
                );
            if (!last) {
              const leave = tall - 100 + (i ? 45 : 0) + 4;
              line
                .fromTo(
                  lines,
                  { yPercent: 0 },
                  {
                    yPercent: -115,
                    duration: 26,
                    stagger: 4,
                    ease: "power2.in",
                    immediateRender: false,
                  },
                  leave,
                )
                .fromTo(
                  rest,
                  { y: 0, autoAlpha: 1 },
                  {
                    y: -40,
                    autoAlpha: 0,
                    duration: 22,
                    immediateRender: false,
                  },
                  leave,
                );
            }
            return line;
          });
        });

        // Below the film the page keeps moving with the same tiles and covers.
        const page = film.closest(".landing")!;
        const pick = gsap.utils.selector(page);
        const enter = (trigger: Element, end = "top 58%") => ({
          trigger,
          start: "top 96%",
          end,
          scrub: 0.4,
        });
        pick("main > section h2").forEach((title: Element) =>
          split(title, (lines) =>
            gsap.from(lines, {
              yPercent: 115,
              stagger: 0.15,
              scrollTrigger: enter(title),
            }),
          ),
        );
        pick(".who tbody tr").forEach((row: Element) => {
          gsap.from(row.children, {
            y: 70,
            autoAlpha: 0,
            stagger: 0.12,
            scrollTrigger: enter(row, "top 70%"),
          });
          gsap.fromTo(
            row.querySelector(".cover"),
            { clipPath: "inset(0 100% 0 0)" },
            {
              clipPath: "inset(0 0% 0 0)",
              ease: "none",
              scrollTrigger: {
                trigger: row,
                start: "top 78%",
                end: "top 50%",
                scrub: 0.4,
              },
            },
          );
        });
        pick(".faq details").forEach((item: Element) =>
          gsap.from(item, {
            y: 60,
            autoAlpha: 0,
            scrollTrigger: enter(item, "top 76%"),
          }),
        );
        const footer = page.querySelector(".site-footer")!;
        gsap.from(footer.querySelectorAll(".wordmark rect"), {
          y: () => gsap.utils.random(-9, -2),
          x: () => gsap.utils.random(-5, 5),
          rotation: () => gsap.utils.random(-180, 180),
          transformOrigin: "50% 50%",
          autoAlpha: 0,
          ease: "power2.out",
          stagger: { amount: 0.6, from: "random" },
          scrollTrigger: {
            trigger: footer,
            start: "top 92%",
            end: "bottom bottom",
            scrub: 0.5,
          },
        });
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
    <div className="film" ref={root} data-motion={motion}>
      <div className="stage" aria-hidden>
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/board-tall.webp" />
          {/* Art-directed still under the canvas, so a plain picture element. */}
          <img src="/board-wide.webp" alt="" fetchPriority="high" />
        </picture>
        {/* A lost or disposed WebGL context cannot be reused, so remount it. */}
        <canvas ref={canvas} key={String(motion)} />
        <div className="shade" ref={shade} />
      </div>
      <div className="stops">{children}</div>
    </div>
  );
}
