"use client";

import Link from "next/link";
import { Brand } from "@/components/Brand";
import MotionSwitch from "@/components/MotionSwitch";
import { copy, type Lang } from "./copy";

export default function Header({ lang }: { lang: Lang }) {
  const { nav, motion } = copy[lang];
  return (
    <header className="nav">
      <Brand />
      <nav aria-label="MaskPay">
        <a href="#how">{nav.how}</a>
        <a href="#who">{nav.who}</a>
        <a href="#faq">{nav.faq}</a>
      </nav>
      <div className="nav-end">
        <MotionSwitch labels={motion} />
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
