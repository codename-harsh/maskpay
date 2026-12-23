"use client";

import { useState, type PointerEvent } from "react";
import { ScanEye, X } from "lucide-react";

// Fictional values only. The demo never reads a profile, payment or QR upload.
export const example = { name: "Asha Rao", id: "sample@upi", amount: "₹240" };

export default function XRay() {
  const [pinned, setPinned] = useState(false);

  function inspect(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType !== "mouse" || pinned) return;
    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = (100 * (e.clientX - rect.left)) / rect.width;
    const y = (100 * (e.clientY - rect.top)) / rect.height;
    target.style.setProperty("--lens-x", x + "%");
    target.style.setProperty("--lens-y", y + "%");
    target.toggleAttribute("data-inspecting", y < 96 && y > 3);
  }

  return (
    <button
      type="button"
      className="xray"
      aria-label="X-ray demo"
      aria-pressed={pinned}
      onPointerMove={inspect}
      onPointerEnter={inspect}
      onPointerLeave={(e) => e.currentTarget.removeAttribute("data-inspecting")}
      onClick={(e) => {
        e.currentTarget.removeAttribute("data-inspecting");
        setPinned(!pinned);
      }}
      onBlur={() => setPinned(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.removeAttribute("data-inspecting");
          setPinned(false);
        }
      }}
    >
      <span className="lens" aria-hidden={!pinned}>
        <span className="lens-dial" />
        <span className="lens-data">
          <span>Direct QR · Demo</span>
          <strong>{example.id}</strong>
          <span>
            {example.name} &nbsp; / &nbsp; {example.amount}
          </span>
        </span>
      </span>
      <span className="lens-toggle">
        {pinned ? <X size={15} /> : <ScanEye size={16} />}
        {pinned ? "Close X-ray" : "X-ray demo"}
      </span>
      {pinned && (
        <span className="lens-announcement" role="status">
          A direct QR can expose the UPI ID {example.id}, name {example.name}{" "}
          and amount {example.amount}.
        </span>
      )}
    </button>
  );
}
