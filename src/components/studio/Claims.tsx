import { useEffect, useState } from "react";
import type { Claim, ClaimState } from "@/lib/claims";
import { readClaim, resolveClaim, type ManagedPass } from "@/lib/pass-client";

type Seen = { utr: string; ref: string };
export const utrsKey = "maskpay_utrs_v1";
/** Numbers already marked received here, to spot one being used twice. */
export function seen(): Seen[] {
  try {
    const list = JSON.parse(localStorage.getItem(utrsKey) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
export function remember(utr: string, ref: string, state: ClaimState) {
  const rest = seen().filter((s) => s.ref !== ref);
  if (state === "received") rest.unshift({ utr, ref });
  try {
    localStorage.setItem(utrsKey, JSON.stringify(rest.slice(0, 300)));
  } catch {}
}

export default function Claims({
  pass,
  claims,
}: {
  pass: ManagedPass;
  claims: Claim[];
}) {
  const [utrs, setUtrs] = useState<Record<string, string>>({});
  const [decided, setDecided] = useState<Record<string, ClaimState>>({});
  const [past, setPast] = useState<Seen[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    void Promise.all(
      claims.map(async (c) => [c.ref, await readClaim(pass, c)] as const),
    ).then((entries) => {
      if (disposed) return;
      setUtrs(Object.fromEntries(entries));
      setPast(seen());
    });
    return () => {
      disposed = true;
    };
  }, [pass, claims]);

  async function decide(ref: string, state: ClaimState) {
    setBusy(ref);
    setError("");
    try {
      await resolveClaim(pass, ref, state);
      remember(utrs[ref], ref, state);
      setPast(seen());
      setDecided((all) => ({ ...all, [ref]: state }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Try again.");
    } finally {
      setBusy("");
    }
  }
  const list = claims.filter((c) => c.ref in utrs).reverse();
  if (!list.length) return null;
  return (
    <section className="claims" aria-label="Payment claims">
      <h3>Payers who say they paid</h3>
      <p>
        Find each UTR and its amount in your bank or UPI app before you confirm.
      </p>
      <ul>
        {list.map(({ ref, at, state: sent }) => {
          const state = decided[ref] ?? sent;
          const utr = utrs[ref];
          const repeat =
            !!utr &&
            (past.some((s) => s.utr === utr && s.ref !== ref) ||
              list.some((c) => c.ref !== ref && utrs[c.ref] === utr));
          return (
            <li key={ref} data-state={state}>
              <div>
                <b className="utr">{utr || "Unreadable number"}</b>
                <span>
                  {new Date(at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {" · "}
                  {state === "waiting"
                    ? "Not checked yet"
                    : state === "received"
                      ? "You confirmed this"
                      : "You could not find this"}
                </span>
              </div>
              {repeat && (
                <p className="repeat">
                  This UTR was sent more than once. One payment has one UTR.
                </p>
              )}
              <div className="decide">
                {utr && state !== "received" && (
                  <button
                    disabled={!!busy}
                    onClick={() => decide(ref, "received")}
                  >
                    Money received
                  </button>
                )}
                {state !== "missing" && (
                  <button
                    disabled={!!busy}
                    onClick={() => decide(ref, "missing")}
                  >
                    Not found
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="repeat">
          {error}
        </p>
      )}
    </section>
  );
}
