"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** A row of tiles turns over between pages. Never on the first load. */
export default function Wipe() {
  const path = usePathname();
  const previous = useRef(path);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    let still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      const choice = localStorage.getItem("maskpay_motion");
      if (choice) still = choice === "off";
    } catch {
      /* Keep the device setting. */
    }
    if (still) return;
    Array.from(row.current!.children).forEach((tile, i) =>
      tile.animate(
        [
          { transform: "scaleY(1)", background: "#ff2f73" },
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
  }, [path]);
  return (
    <div className="wipe" ref={row} aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
