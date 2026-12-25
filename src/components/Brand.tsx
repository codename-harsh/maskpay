import Link from "next/link";
import mark from "@/lib/mark.json";
import { blocks } from "@/lib/pixels";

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

const word = "MASKPAY";
const columns = word.length * 6 - 1;
const tiles = blocks(word, columns);
/** The board's tiles again. "PAY" stays covered until someone points at it. */
function Wordmark() {
  return (
    <svg
      className="wordmark"
      viewBox={`0 0 ${columns} 7`}
      role="img"
      aria-label="MaskPay"
    >
      {Array.from(tiles, (on, i) => {
        const x = i % columns,
          y = Math.floor(i / columns);
        const covered = x >= 24 && x % 6 !== 5;
        if (!on && !covered) return null;
        return (
          <rect
            key={i}
            x={x + 0.04}
            y={y + 0.04}
            width=".92"
            height=".92"
            rx=".09"
            className={covered ? (on ? "cover-on" : "cover-off") : undefined}
            style={
              covered
                ? { transitionDelay: (x - 24 + y) * 18 + "ms" }
                : undefined
            }
          />
        );
      })}
    </svg>
  );
}
export function Footer() {
  return (
    <footer className="site-footer wrap">
      <Wordmark />
      <div>
        <span>
          Built by{" "}
          <a
            href="https://www.linkedin.com/in/codenameharsh07/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Harshvardhan Singh
          </a>
        </span>
        <a
          href="https://github.com/codename-harsh/maskpay"
          target="_blank"
          rel="noopener noreferrer"
        >
          Source code
        </a>
        <Link href="/#who">Who sees what</Link>
        <Link href="/#faq">Questions</Link>
      </div>
    </footer>
  );
}
