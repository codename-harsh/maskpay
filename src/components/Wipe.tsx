"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";

/** A row of tiles turns over between pages. Never on the first load. */
export default function Wipe() {
  const path = usePathname();
  const previous = useRef(path);
  const row = useRef<HTMLDivElement>(null);
  const motion = useMotion();
  // motion.css reads this.
  useEffect(() => {
    document.documentElement.dataset.motion = motion ? "on" : "off";
  }, [motion]);
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    if (!motion) return;
    Array.from(row.current!.children).forEach((tile, i) =>
      tile.animate(
        [
          { transform: "scaleY(1)", background: "#2b55f5" },
          { transform: "scaleY(1)", background: "#efe6d5", offset: 0.35 },
          { transform: "scaleY(0)", background: "#efe6d5" },
        ],
        {
          duration: 420,
          delay: i * 22,
          fill: "backwards",
          easing: "cubic-bezier(.6,0,.2,1)",
        },
      ),
    );
  }, [path, motion]);
  return (
    <div className="wipe" ref={row} aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
