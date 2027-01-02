"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** A short list of buttons behind one button. Closes after any choice. */
export default function Menu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDetailsElement>(null);
  const close = () => {
    box.current!.open = false;
  };
  useEffect(() => {
    const outside = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  // Focus returns here, so a closed dialog does not send the keyboard to the
  // top of the page.
  const back = () => box.current?.querySelector("summary")?.focus();
  return (
    <details
      className="menu"
      ref={box}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !box.current?.open) return;
        back();
        close();
      }}
    >
      <summary>
        {label} <ChevronDown aria-hidden />
      </summary>
      <div
        onClickCapture={() => {
          back();
          close();
        }}
      >
        {children}
      </div>
    </details>
  );
}
