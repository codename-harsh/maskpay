import Intro from "@/components/landing/Intro";

import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  CircleOff,
  Clock3,
  EyeOff,
  Plus,
  ScanLine,
  ShieldCheck,
  Split,
  Users,
} from "lucide-react";
import { Footer } from "@/components/Brand";
import {
  PassArt,
  introPattern,
  Pattern,
  Shield,
  storyPatterns,
} from "@/components/landing/PassArt";
import { Header, PauseMotion } from "@/components/landing/Controls";
import Story from "@/components/landing/Story";
import "./home.css";
import "@/components/landing/xray.css";
import "@/components/landing/story.css";

export const metadata = { alternates: { canonical: "/" } };

const features = [
  [
    EyeOff,
    "Mask your ID",
    "The shared QR contains a link. Your UPI ID stays out of the image and URL.",
  ],
  [
    Clock3,
    "Set an expiry",
    "Choose how long a pass works, from a few minutes to a full day.",
  ],
  [
    ScanLine,
    "Limit uses",
    "Choose how many times the pass can hand out a UPI payment link.",
  ],
  [
    CircleOff,
    "Revoke access",
    "Disable an active link or replace it with a fresh QR from your studio.",
  ],
  [
    Split,
    "Split a bill",
    "Add a tip, choose the group size and share one QR with the amount per person.",
  ],
  [
    Users,
    "Repeat a request",
    "Save a template on this browser. Create a fresh QR in one tap or edit the details before sharing.",
  ],
] as const;
const faq = [
  [
    "What does MaskPay hide?",
    "A masked QR and its link keep your full UPI ID out of public view. Anyone with an active link can request the payment details, including your UPI ID. Their payment app may show your registered name. Use a display name and note you’re happy to share.",
  ],
  [
    "How do I scan a MaskPay QR?",
    "Use your phone’s camera or a QR reader that opens web links. Review the pass and continue to an installed UPI app. Some payment apps only scan direct UPI codes. You can create a direct QR in the studio, which includes your full ID and has no access controls.",
  ],
  [
    "What counts as a use?",
    "Each successful request for a UPI link counts once, even if the person cancels in their payment app. Viewing the pass is free. Expiry and revocation stop new requests. Anyone who already has your details can still reuse them.",
  ],
  [
    "Where is my information stored?",
    "Your browser reads the QR image locally. Masked passes expire within 24 hours. The server encrypts their details in private Vercel storage. Cleanup is scheduled one day after the last change, rounded to UTC midnight. Recent passes and their management keys stay on this browser. Saved profiles and templates include your full UPI ID and stay here until deleted. Use a trusted device.",
  ],
  [
    "Does MaskPay process payments?",
    "MaskPay prepares a payment request. Always check the recipient and amount in your UPI app before approving it. Only your bank or payment app can confirm a transfer. MaskPay never asks for your PIN.",
  ],
];
export default function Home() {
  return (
    <main>
      <section className="hero">
        <div className="vault-hall" aria-hidden="true">
          <div className="vault-wall" />
          <div className="vault-reflection" />
        </div>
        <Header />
        <div className="hero-body wrap">
          <div className="pitch">
            <div className="eyebrow">
              <ShieldCheck size={17} strokeWidth={1.8} /> UPI privacy studio
            </div>
            <h1>
              Your UPI QR,
              <br />
              <em>masked.</em>
            </h1>
            <p>
              Turn your UPI QR into a private, expiring pass. Set use limits and
              revoke access anytime.
            </p>
            <div className="hero-actions">
              <Link href="/dashboard" className="btn large">
                Mask my QR <ArrowRight size={21} />
              </Link>
              <a href="#how" className="btn light large">
                <span className="play" aria-hidden="true" /> How it works
              </a>
            </div>
          </div>
          <PassArt />
        </div>
        <div className="hero-bottom wrap">
          <a href="#how">
            Scroll to explore <ArrowDown size={16} />
          </a>
          <Intro pattern={introPattern}>
            <Pattern />
          </Intro>
          <PauseMotion />
        </div>
      </section>
      <Story patterns={storyPatterns}>
        <Shield prefix="chapter" />
      </Story>
      <section id="features">
        <div className="wrap">
          <span className="eyebrow">Features</span>
          <h2>
            Sharing on <em>your terms.</em>
          </h2>
          <div className="features">
            {features.map(([Icon, title, copy]) => (
              <article key={title}>
                <Icon size={29} strokeWidth={1.6} />
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
          <Link className="btn large" href="/dashboard">
            Open studio <ArrowRight size={20} />
          </Link>
        </div>
      </section>
      <section id="faq" className="wrap">
        <div>
          <span className="eyebrow">FAQ</span>
          <h2>
            Common <em>questions.</em>
          </h2>
        </div>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={20} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <Footer />
    </main>
  );
}
