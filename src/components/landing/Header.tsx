"use client";

import Link from "next/link";
import { Brand } from "@/components/Brand";
import { setMotion, useMotion } from "@/lib/motion";
import { copy, type Lang } from "./copy";

export default function Header({ lang }: { lang: Lang }) {
  const motion = useMotion();
  const { nav, motion: label } = copy[lang];
  return (
    <header className="nav">
      <Brand />
      <nav aria-label="MaskPay">
        <a href="#how">{nav.how}</a>
        <a href="#who">{nav.who}</a>
        <a href="#faq">{nav.faq}</a>
      </nav>
      <div className="nav-end">
        <button
          className="motion"
          aria-pressed={motion}
          onClick={() => setMotion(!motion)}
        >
          <i aria-hidden />
          <span>{label[motion ? 0 : 1]}</span>
        </button>
        <Link
          href={lang === "en" ? "/hi" : "/"}
          hrefLang={lang === "en" ? "hi" : "en"}
          lang={lang === "en" ? "hi" : "en"}
        >
          {nav.other}
        </Link>
        <Link className="btn small" href="/dashboard">
          {nav.studio}
        </Link>
      </div>
    </header>
  );
}
