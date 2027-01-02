"use client";

import { setMotion, useMotion } from "@/lib/motion";

export default function MotionSwitch({
  labels: [on, off],
}: {
  labels: readonly [string, string];
}) {
  const motion = useMotion();
  return (
    <button
      className="motion"
      aria-pressed={motion}
      onClick={() => setMotion(!motion)}
    >
      <i aria-hidden />
      <span>{motion ? on : off}</span>
    </button>
  );
}
