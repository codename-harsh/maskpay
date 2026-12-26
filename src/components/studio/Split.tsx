import { useState } from "react";
import { rupees, splitAmount } from "@/lib/upi-parser";

export default function Split({
  initial,
  apply,
  room,
}: {
  initial: string;
  apply: (amount: string, count: number) => void;
  room: (amount: string) => void;
}) {
  const [total, setTotal] = useState(initial);
  const [people, setPeople] = useState("2");
  const [tip, setTip] = useState(0);
  const amount = splitAmount(
    total.trim().replaceAll(",", ""),
    Number(people),
    tip,
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (amount) apply(amount, Number(people));
      }}
      className="stack"
    >
      <div className="pair">
        <label>
          Bill total (₹)
          <input
            inputMode="decimal"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            placeholder="1,200"
          />
        </label>
        <label>
          People
          <input
            type="number"
            min="2"
            max="100"
            value={people}
            onChange={(e) => setPeople(e.target.value)}
          />
        </label>
      </div>
      <div>
        Tip
        <div className="segments">
          {[0, 5, 10, 15].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={t === tip}
              onClick={() => setTip(t)}
            >
              {t}%
            </button>
          ))}
        </div>
      </div>
      <div className="split-summary">
        <strong>
          {amount ? rupees(amount) + " each" : "Enter a total and 2–100 people"}
        </strong>
        <p>
          Rounded up to the nearest paise. For a masked pass, the use limit will
          match the group size.
        </p>
      </div>
      <button className="btn" disabled={!amount}>
        Apply split
      </button>
      <button type="button" className="btn light" onClick={() => room(amount)}>
        Track who paid in a split room
      </button>
    </form>
  );
}
