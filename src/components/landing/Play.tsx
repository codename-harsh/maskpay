"use client";

import { Play as Icon } from "lucide-react";
import { setMotion, useCalmDevice } from "@/lib/motion";

/** Shown only when the device setting, not the visitor, turned motion off. */
export default function Play({ label }: { label: string }) {
  if (!useCalmDevice()) return null;
  return (
    <button className="play" onClick={() => setMotion(true)}>
      <Icon aria-hidden /> {label}
    </button>
  );
}
