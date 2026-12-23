"use client";

import { ArrowUpRight, Menu, Pause, Play, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "../Brand";

export function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header
      className="nav wrap"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <Brand />
      <nav
        className={open ? "shown" : ""}
        id="navigation"
        onClick={() => setOpen(false)}
      >
        <a href="#how">How it works</a>
        <a href="#features">Features</a>
        <a href="#faq">FAQ</a>
      </nav>
      <Link className="btn light" href="/dashboard">
        Open studio <ArrowUpRight size={18} />
      </Link>
      <button
        className="menu"
        aria-label="Toggle navigation"
        aria-controls="navigation"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
    </header>
  );
}

export function PauseMotion() {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-paused", paused);
    return () => document.documentElement.removeAttribute("data-paused");
  }, [paused]);
  return (
    <button
      aria-label={paused ? "Resume animations" : "Pause animations"}
      title={paused ? "Resume animations" : "Pause animations"}
      className="icon-btn pause"
      onClick={() => setPaused(!paused)}
    >
      {paused ? (
        <Play size={15} fill="currentColor" />
      ) : (
        <Pause size={14} fill="currentColor" />
      )}
    </button>
  );
}
