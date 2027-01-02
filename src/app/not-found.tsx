import Link from "next/link";
import { Brand } from "@/components/Brand";
import { blocks } from "@/lib/pixels";

export const metadata = {
  title: "Page not found",
  description: "There is no page at this address.",
};

// 404 on the board, with the middle tile block covered like a hidden ID.
const columns = 17;
const tiles = blocks("4#4", columns);

export default function NotFound() {
  return (
    <main className="wrap stopped">
      <Brand />
      <section>
        <svg viewBox={`0 0 ${columns} 7`} role="img" aria-label="404">
          {Array.from(tiles, (tile, i) => (
            <rect
              key={i}
              x={(i % columns) + 0.04}
              y={Math.floor(i / columns) + 0.04}
              width=".92"
              height=".92"
              rx=".09"
              data-tile={tile}
            />
          ))}
        </svg>
        <h1>There is no page here</h1>
        <p>
          The link may be cut short or mistyped. If someone sent it to you, ask
          them to send it again.
        </p>
        <div>
          <Link className="btn big" href="/dashboard">
            Make a QR
          </Link>
          <Link className="btn big light" href="/">
            Go to the home page
          </Link>
        </div>
      </section>
    </main>
  );
}
