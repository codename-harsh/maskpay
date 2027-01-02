"use client";

import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/wght.css";
import "./globals.css";
import Stopped from "@/components/Stopped";

/** Replaces the root layout when the layout itself crashes. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body>
        <Stopped />
      </body>
    </html>
  );
}
