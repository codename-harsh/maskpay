import { useState } from "react";
import { ArrowRight, Clock3 } from "lucide-react";
import { rupees } from "@/lib/upi-parser";
import type { ManagedPass } from "@/lib/pass-client";
import { timer, usePassStatus } from "./usePassStatus";

type Select = (pass: ManagedPass) => void;
function PassRow({ pass, select }: { pass: ManagedPass; select: Select }) {
  const status = usePassStatus(pass, 15000);
  const waiting = status.claims.filter((c) => c.state === "waiting").length;
  return (
    <div className="row recent-pass">
      <button onClick={() => select(pass)}>
        <b>
          {pass.alias} · {rupees(pass.amount)}
        </b>
        <span>
          {pass.masked}
          {pass.note ? " · " + pass.note : ""}
        </span>
        <span className="recent-stats">
          <Clock3 size={13} />
          {status.locked
            ? "Locked"
            : status.exhausted
              ? "Limit reached"
              : status.expired
                ? "Expired"
                : status.closed
                  ? "Closed"
                  : timer(status.seconds)}
          {" · "}
          {status.uses}
          {status.limit ? " / " + status.limit : ""} uses
          {status.sync === "retrying"
            ? " · Offline"
            : status.sync === "checking"
              ? " · Updating"
              : ""}
        </span>
        {waiting > 0 && (
          <span className="to-check">
            {waiting} payment {waiting === 1 ? "claim" : "claims"} to check
          </span>
        )}
      </button>
      <ArrowRight size={17} />
    </div>
  );
}

export default function Recent({
  passes,
  select,
}: {
  passes: ManagedPass[];
  select: Select;
}) {
  const [page, setPage] = useState(0);
  // Poll only the three visible passes, regardless of history length.
  const last = Math.max(0, Math.ceil(passes.length / 3) - 1);
  const current = Math.min(page, last);
  return (
    <>
      <p>
        Choose a pass to share, replace or revoke. Uses count UPI link requests,
        not payments.
      </p>
      {!passes.length && <p>You have no recent passes.</p>}
      {passes.slice(current * 3, current * 3 + 3).map((pass) => (
        <PassRow key={pass.key} pass={pass} select={select} />
      ))}
      {last > 0 && (
        <div className="pagination">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span>
            {current + 1} / {last + 1}
          </span>
          <button
            disabled={current === last}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
