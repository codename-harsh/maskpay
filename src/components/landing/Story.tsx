"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, Ban, LockKeyhole, ScanLine } from "lucide-react";
import Burn from "../Burn";
import { Mark } from "../Brand";

const frames = [
  [
    "Exposed",
    "Read your QR.",
    "A direct UPI code can include your name and phone number. Upload the image to see what a scan reveals. The image stays on your device.",
  ],
  [
    "Sealed",
    "Mask your ID.",
    "Set a timer and a use limit. Your new QR opens a preview. Only continuing to UPI releases payment details and counts as a use.",
  ],
  [
    "Burned",
    "Revoke the pass.",
    "Disable the link from your studio. Even a saved screenshot of this QR will lead to a closed pass. Previously released IDs can still be used.",
  ],
  [
    "Renewed",
    "Share a fresh QR.",
    "Replace a live pass to restart the timer and invalidate the old link. After revoking, create a new pass from the same profile.",
  ],
];

export default function Story() {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLElement>(null);
  useEffect(() => {
    const section = track.current!;
    function update() {
      const { height, top } = section.getBoundingClientRect();
      setIndex(
        Math.max(
          0,
          Math.min(
            3,
            Math.floor((-top / Math.max(1, height - innerHeight)) * 3.7 + 0.1),
          ),
        ),
      );
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  function select(i: number) {
    const { top, height } = track.current!.getBoundingClientRect();
    window.scrollBy({ top: top + Math.max(1, height - innerHeight) * (i / 3) });
  }
  const [name, title, copy] = frames[index];
  return (
    <section id="how" ref={track} className="story">
      <div className="story-view wrap">
        <div className="story-text">
          <div className="eyebrow">
            How it works &nbsp; / &nbsp; 0{index + 1} — 04
          </div>
          <div className="caption" key={name}>
            <h2>{title}</h2>
            <p>{copy}</p>
          </div>
          <div className="chapters">
            {frames.map(([label], i) => (
              <button
                key={label}
                aria-pressed={index === i}
                onClick={() => select(i)}
              >
                {label}
              </button>
            ))}
          </div>
          {index === 3 && (
            <Link className="btn" href="/dashboard">
              Create a pass <ArrowRight size={18} />
            </Link>
          )}
        </div>
        <figure className="story-sample" data-step={index}>
          <div>
            <Mark />
            <span className="eyebrow">{name}</span>
          </div>
          <div className="story-code" key={index}>
            {index === 2 ? (
              <span>
                <Ban size={38} />
                Pass revoked
              </span>
            ) : (
              <>
                <QRCodeSVG
                  value={"MaskPay · demonstration only · " + index}
                  marginSize={4}
                  size={240}
                  title="Illustrative demo QR"
                />
                {index !== 0 && <i className="sweep" />}
              </>
            )}
            <Burn active={index === 2} />
          </div>
          <figcaption>
            {index === 0 ? (
              <>
                <ScanLine size={19} />
                9876543210@upi
              </>
            ) : index === 2 ? (
              "LINK DISABLED"
            ) : (
              <>
                <LockKeyhole size={17} />
                98••••••••@upi
              </>
            )}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
