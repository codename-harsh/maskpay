import QRCode from "qrcode";
import { LockKeyhole } from "lucide-react";
import { Mark } from "../Brand";
import XRay from "./XRay";
import Flux from "./Flux";

const { modules } = QRCode.create("https://maskpay-umber.vercel.app", {
  errorCorrectionLevel: "H",
});
export const introPattern = Array.from(modules.data).join("");
export const storyPatterns = ["Direct", "Masked", "Renewed"].map((label) =>
  Array.from(QRCode.create("MaskPay demo / " + label).modules.data).join(""),
);

export function Pattern() {
  const n = modules.size;
  const finders = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];
  let d = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (
        !modules.get(y, x) ||
        finders.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7)
      )
        continue;
      if (Math.abs(x - (n - 1) / 2) <= 4 && Math.abs(y - (n - 1) / 2) <= 4)
        continue;
      d +=
        "M" +
        (x + 0.28) +
        " " +
        (y + 0.03) +
        "h.44q.25 0 .25 .25v.44q0 .25-.25 .25h-.44q-.25 0-.25-.25v-.44q0-.25 .25-.25Z";
    }
  return (
    <div className="pattern">
      <svg viewBox={"0 0 " + n + " " + n} fill="currentColor">
        {finders.map(([x, y]) => (
          <g key={x + "-" + y} transform={"translate(" + x + " " + y + ")"}>
            <rect
              x=".55"
              y=".55"
              width="5.9"
              height="5.9"
              rx="1.3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
            />
            <rect x="2" y="2" width="3" height="3" rx=".65" />
          </g>
        ))}
        <path d={d} />
      </svg>
      <Mark />
      <i className="sweep" />
    </div>
  );
}

export function Shield({ prefix = "hero" }: { prefix?: string }) {
  const shape =
    "M80 8C98 20 122 27 141 31Q149 33 149 42V72C149 112 120 143 84 158Q80 160 75 158C37 142 11 112 11 72V42Q11 33 19 31C39 27 63 20 80 8Z";
  return (
    <svg className="shield" viewBox="0 0 166 176" fill="none">
      <defs>
        <linearGradient id={prefix + "tint"} x1="0" y1="0" x2=".82" y2="1">
          <stop stopColor="#f8e7d5" />
          <stop offset=".17" stopColor="#766a60" />
          <stop offset=".43" stopColor="#373431" />
          <stop offset=".51" stopColor="#171619" />
          <stop offset=".79" stopColor="#2a2321" />
          <stop offset="1" stopColor="#9a7b65" />
        </linearGradient>
        <linearGradient id={prefix + "edge"} x1="0" y1=".3" x2="1" y2=".67">
          <stop stopColor="#fff" />
          <stop offset=".11" stopColor="#aa845e" />
          <stop offset=".38" stopColor="#f0faff" />
          <stop offset=".67" stopColor="#574336" />
          <stop offset=".88" stopColor="#e9b983" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient id={prefix + "glass"} x1=".23" y1="0" x2=".69" y2=".88">
          <stop stopColor="#fff" stopOpacity=".34" />
          <stop offset=".5" stopColor="#ffeed5" stopOpacity=".24" />
          <stop offset=".51" stopColor="#fff" stopOpacity=".04" />
          <stop offset="1" stopColor="#db803b" stopOpacity=".32" />
        </linearGradient>
      </defs>
      <path
        d={shape}
        transform="translate(6 7)"
        fill="#10141a"
        stroke={"url(#" + prefix + "edge)"}
        strokeWidth="6"
      />
      <path
        d={shape}
        stroke={"url(#" + prefix + "edge)"}
        strokeWidth="7"
        fill={"url(#" + prefix + "tint)"}
      />
      <path
        d={shape}
        fill={"url(#" + prefix + "glass)"}
        stroke="white"
        strokeOpacity=".84"
        strokeWidth="2"
        transform="translate(6.4 6.6) scale(.92)"
      />
      <path
        d="m52 85 20 18 38-45"
        stroke="#7c2800"
        strokeOpacity=".49"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="15"
      />
      <path
        d="m50 81 20 18 38-45"
        stroke="#ff6926"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="15"
      />
    </svg>
  );
}

export function PassArt() {
  return (
    <div className="scene" id="perspective">
      <div className="hover-pass" aria-hidden="true">
        <div className="tilt">
          <div className="depth" />
          <div className="pass-face">
            <div className="pass-head">
              <span>
                <Mark />
                MaskPay
              </span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              >
                <path d="M4 9Q6 12 4 15M8 7Q11 12 8 17M12 5Q16.5 12 12 19M16 3Q22 12 16 21" />
              </svg>
            </div>
            <Pattern />
            <div className="pass-id">
              <LockKeyhole />
              <span>••••••@upi</span>
            </div>
          </div>
          <div className="flare one" />
          <div className="flare two" />
        </div>
        <Shield />
      </div>
      <Flux hero />
      <XRay />
    </div>
  );
}
