import Link from "next/link";
import mark from "@/lib/mark.json";

export function Mark() {
  return (
    <svg
      className="mark"
      viewBox={mark.viewBox}
      aria-hidden="true"
      fill="currentColor"
    >
      <path d={mark.path} fillRule="evenodd" />
    </svg>
  );
}
export function Brand() {
  return (
    <Link href="/" aria-label="MaskPay home" className="brand">
      <Mark />
      MaskPay
    </Link>
  );
}
export function Footer() {
  return (
    <footer className="wrap">
      <Brand />
      <span>
        Built by{" "}
        <a
          href="https://www.linkedin.com/in/codenameharsh07/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Harshvardhan Singh ↗
        </a>
      </span>
      <Link href="/#faq">Help & privacy</Link>
    </footer>
  );
}
