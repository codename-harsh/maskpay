"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Ban, LockKeyhole, ScanLine } from "lucide-react";
import { Mark } from "../Brand";
import { example } from "./XRay";
import Flux from "./Flux";
import { pose, qrRenderer } from "./pass-motion";

const frames = [
  {
    label: "Exposed",
    title: "What a scan",
    emphasis: "reveals.",
    copy: "A regular UPI QR contains your UPI ID. Anyone with the image can read it, along with any name or amount you included.",
    action: "Mask the ID",
  },
  {
    label: "Sealed",
    title: "Share a link,",
    emphasis: "hide the ID.",
    copy: "MaskPay puts a link in the QR. Set an expiry and a use limit. Anyone who continues to UPI while the pass is active can still see your ID.",
    action: "Revoke the pass",
  },
  {
    label: "Burned",
    title: "Close access",
    emphasis: "in one tap.",
    copy: "Revoke the pass to stop new requests, even from screenshots. Anyone who already has your UPI ID can still use it.",
    action: "Make a fresh QR",
  },
  {
    label: "Renewed",
    title: "Fresh QR,",
    emphasis: "fresh limits.",
    copy: "Create a new pass with a new timer and use limit. The revoked link stays closed, even when you share the new QR.",
  },
];

export default function Story({
  patterns,
  children,
}: {
  patterns: string[];
  children: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const section = track.current!;
    const view = section.querySelector<HTMLElement>(".story-view")!;
    const surface = canvas.current!;
    let draw: ReturnType<typeof qrRenderer> | undefined;
    const preference = matchMedia("(prefers-reduced-motion:reduce)");
    const root = document.documentElement;
    let frame = 0;
    let last = -1;
    let still = false;
    let visible = false;
    let entry = -1;
    function update() {
      frame = 0;
      if (!visible) return;
      const { height, top } = section.getBoundingClientRect();
      const distance = height - view.offsetHeight;
      const discrete = preference.matches || root.hasAttribute("data-paused");
      const progress = Math.min(
        3,
        Math.max(0, (-top / Math.max(1, distance)) * 3),
      );
      const selected = Math.round(progress);
      const position = discrete ? selected : progress;
      const approach = discrete
        ? 0
        : Math.max(0, Math.min(1, top / (view.offsetHeight * 0.74)));
      if (position === last && discrete === still && approach === entry) return;
      entry = approach;
      if (selected !== Math.round(last)) setIndex(selected);
      last = position;
      still = discrete;
      pose(view, position, discrete, approach);
      draw ??= qrRenderer(surface, patterns);
      draw(position);
    }
    function schedule() {
      if (visible && !frame) frame = requestAnimationFrame(update);
    }
    // Warm up the scene just before it enters the viewport.
    const visibility = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          view.classList.add("ready");
          schedule();
        }
      },
      { rootMargin: "-1px 0px" },
    );
    visibility.observe(section);
    const observer = new MutationObserver(schedule);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-paused"],
    });
    const resize = new ResizeObserver(schedule);
    resize.observe(view);
    resize.observe(section);
    window.addEventListener("scroll", schedule, { passive: true });
    preference.addEventListener("change", schedule);
    return () => {
      observer.disconnect();
      visibility.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      preference.removeEventListener("change", schedule);
    };
  }, [patterns]);

  function select(i: number) {
    const section = track.current!;
    const { top, height } = section.getBoundingClientRect();
    const distance =
      height - section.querySelector<HTMLElement>(".story-view")!.offsetHeight;
    window.scrollBy({
      top: top + distance * (i / 3),
      behavior: document.documentElement.hasAttribute("data-paused")
        ? "instant"
        : "auto",
    });
  }

  const { title, emphasis, copy, action } = frames[index];
  return (
    <section id="how" ref={track} className="story" aria-label="How it works">
      <div className="story-view">
        <div className="wrap story-grid">
          <div className="chamber" aria-hidden="true">
            <div className="plinth" />
            <div className="model">
              <div className="assembly">
                <div className="depth" />
                <div className="pass-face">
                  <div className="pass-head">
                    <span>
                      <Mark />
                      MaskPay
                    </span>
                    <small>Demo</small>
                  </div>
                  <div className="chip" />
                  <div className="plate-id">
                    {index === 0 ? (
                      <span>
                        <ScanLine />
                        {example.id}
                      </span>
                    ) : index === 2 ? (
                      <span className="disabled-id">Link disabled</span>
                    ) : (
                      <span>
                        <LockKeyhole />
                        ••••••@upi
                      </span>
                    )}
                  </div>
                </div>
                <div className="code-bed" />
                <div className="code-glass">
                  <canvas width={1080} height={1080} ref={canvas} />
                  <div className="reading-light" />
                  <div className="terminated">
                    <Ban />
                    <strong>Revoked</strong>
                  </div>
                </div>
                {children}
              </div>
            </div>
            <Flux />
            <div className="impact" key={index} />
          </div>
          <div className="story-text">
            <div className="eyebrow">
              <span>
                0{index + 1} <i>/ 04</i>
              </span>{" "}
              How it works
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div className="caption" key={title}>
                <h2>
                  {title}
                  <br />
                  <em>{emphasis}</em>
                </h2>
                <p>{copy}</p>
              </div>
            </div>
            <div className="chapters" role="group" aria-label="Pass stages">
              {frames.map(({ label }, i) => (
                <button
                  key={label}
                  aria-pressed={index === i}
                  onClick={() => select(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            {action ? (
              <button className="story-next" onClick={() => select(index + 1)}>
                {action}
                <ArrowRight size={18} />
              </button>
            ) : (
              <Link className="btn" href="/dashboard">
                Create a pass <ArrowRight size={18} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
