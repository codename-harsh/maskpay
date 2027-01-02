"use client";

import { Mark } from "./Brand";

/** Shown in place of a page that crashed. Nothing here may depend on it. */
export default function Stopped({ path = "" }: { path?: string }) {
  const studio = path.startsWith("/dashboard");
  // After a crash nobody knows how far a payment got, so every other page warns
  // about paying twice. In both languages, because the chosen one is lost.
  return (
    <main className="wrap stopped">
      <title>Page stopped | MaskPay</title>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load leaves the crash behind */}
      <a href="/" aria-label="MaskPay home" className="brand">
        <Mark />
        MaskPay
      </a>
      <section role="alert">
        <h1>This page stopped working</h1>
        {studio ? (
          <p>
            Load it again to continue. QRs and rooms you already shared are not
            affected.
          </p>
        ) : (
          <>
            <p>
              Load it again to continue. If you were paying, check your UPI app
              first so you don’t pay twice.
            </p>
            <p lang="hi">
              पेज रुक गया है। इसे फिर से खोलें। अगर आप पैसे भेज रहे थे, तो पहले अपना UPI ऐप
              देख लें, ताकि दो बार भुगतान न हो।
            </p>
          </>
        )}
        <div>
          {/* A reload also fixes files that a new release has replaced, which
              rendering again would not. It keeps the key after "#". */}
          <button className="btn big" onClick={() => location.reload()}>
            Load again{!studio && <span lang="hi">फिर से खोलें</span>}
          </button>
        </div>
      </section>
    </main>
  );
}
