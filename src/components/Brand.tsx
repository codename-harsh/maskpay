import Link from "next/link";

export function Mark() {
  return (
    <svg
      className="mark"
      viewBox="0 0 44 34"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M0 29 10 5q1-2.6 3.8-2.6H21L10.3 29q-1 2.6-3.8 2.6H2q-3 0-2-2.6Zm13.4 2.6L24.2 5Q25.2 2.4 28 2.4h6l9.7 26.3q1.1 2.9-2 2.9h-6.1q-2.6 0-3.6-2.6l-3.5-10.1-4.3 10.2q-1 2.5-3.7 2.5Z" />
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
