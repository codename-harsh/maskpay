"use client";
import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  Bookmark,
  Clock3,
  FileUp,
  History,
  Link2,
  ShieldCheck,
  SplitSquareHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  parseUpi,
  validVpa,
  masked,
  upiUri,
  rupees,
  validate,
  type ManagedPass,
  type Payment,
  type Settings,
} from "@/lib/upi-parser";
import { request, readImage } from "@/lib/browser";
import Output, { type Result } from "./Output";
import Split from "./Split";

type Profile = { alias: string; vpa: string };
type Panel = "Author" | "Profiles" | "Recent passes" | "Split bill";
const profilesKey = "maskpay_personas_v2",
  historyKey = "maskpay_passes_v3";
const initial: Settings = {
  vpa: "",
  alias: "",
  amount: "",
  note: "",
  minutes: 15,
  limit: 0,
};
function readList<T>(key: string): T[] {
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  return Array.isArray(list) ? list : [];
}
function recent() {
  return readList<ManagedPass>(historyKey).filter(
    (p) =>
      p &&
      p.expires > Date.now() &&
      /^[\w-]{32}\.[\w-]{32}$/.test(p.token) &&
      typeof p.alias === "string" &&
      typeof p.ownerKey === "string",
  );
}

export default function Studio() {
  const [draft, setDraft] = useState(initial);
  const [direct, setDirect] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [panel, setPanel] = useState<Panel>("Profiles");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [history, setHistory] = useState<ManagedPass[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const current = result && "pass" in result ? result.pass : null;

  function refresh() {
    try {
      setProfiles(
        readList<Profile>(profilesKey).filter(
          (p) =>
            p &&
            typeof p.alias === "string" &&
            typeof p.vpa === "string" &&
            validVpa(p.vpa),
        ),
      );
      const passes = recent();
      setHistory(passes);
      localStorage.setItem(historyKey, JSON.stringify(passes));
    } catch {
      setWarning(
        "Browser storage unavailable. Keep this tab open to manage your pass.",
      );
    }
  }
  useEffect(() => {
    const frame = requestAnimationFrame(refresh);
    window.addEventListener("storage", refresh);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  function open(name: Panel) {
    refresh();
    setPanel(name);
    dialog.current?.showModal();
  }
  function saveProfiles(items: Profile[]) {
    try {
      localStorage.setItem(profilesKey, JSON.stringify(items));
      setProfiles(items);
      setMessage("Profiles updated on this browser.");
    } catch {
      setWarning("Couldn’t save profiles. Check your browser storage.");
    }
  }
  function saveHistory(pass: ManagedPass | null, previous?: string) {
    try {
      const items = recent().filter((p) => p.token !== previous);
      if (pass) items.unshift(pass);
      localStorage.setItem(historyKey, JSON.stringify(items));
      setHistory(items);
    } catch {
      setWarning(
        "Couldn’t save this change to recent passes. Keep this tab open.",
      );
    }
  }
  function update(fields: Partial<Settings>) {
    setRevoked(false);
    setResult(null);
    setError("");
    setMessage("");
    setDraft((prev) => ({ ...prev, ...fields }));
  }
  function imported(payment: Payment) {
    setEditing(null);
    update(payment);
    setMessage(
      "Check the UPI ID, public name, amount and note. Other fields from the original QR are omitted.",
    );
  }
  async function upload(file?: File) {
    if (!file || busy) return;
    setEditing(null);
    setRevoked(false);
    setBusy(true);
    setRevoked(false);
    setResult(null);
    setError("");
    setMessage("");
    try {
      imported(await readImage(file));
    } catch (err) {
      setDraft(initial);
      setError(err instanceof Error ? err.message : "Try another image.");
    } finally {
      setBusy(false);
    }
  }
  function show(value: Result) {
    setRevoked(false);
    setResult(value);
    requestAnimationFrame(() =>
      document.getElementById("output")?.scrollIntoView({ block: "nearest" }),
    );
  }
  async function generate() {
    if (busy) return;
    const settings = {
      ...draft,
      vpa: draft.vpa.trim(),
      alias: draft.alias.trim(),
      note: draft.note.trim(),
    };
    const problem = validate(settings);
    setError(problem);
    setMessage("");
    if (problem) return;
    setDraft(settings);
    setBusy(true);
    try {
      if (direct) {
        show({
          direct: upiUri(
            settings,
            "MP" + crypto.randomUUID().replaceAll("-", "").slice(0, 24),
          ),
        });
      } else {
        const pass = await request<ManagedPass>("/api/qr/generate", settings);
        saveHistory(pass);
        show({ pass });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function manage(action: "rotate" | "revoke") {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const next = await request<ManagedPass>("/api/qr/" + action, {
        token: current.token,
        ownerKey: current.ownerKey,
      });
      if (action === "revoke") {
        saveHistory(null, current.token);
        setRevoked(true);
        setMessage("Pass revoked. The old link is disabled.");
      } else {
        saveHistory(next, current.token);
        show({ pass: next });
        setMessage("Pass replaced. Share the new QR.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      className="workbench"
      onPaste={(event) => {
        const file = event.clipboardData.files[0];
        if (file) {
          event.preventDefault();
          void upload(file);
        }
      }}
    >
      <div className="studio-heading">
        <h1>
          QR <em>studio.</em>
        </h1>
        <div>
          <button disabled={busy} onClick={() => open("Author")}>
            Author
          </button>
          <button disabled={busy} onClick={() => open("Profiles")}>
            <Users /> Profiles
          </button>
          <button disabled={busy} onClick={() => open("Recent passes")}>
            <History /> Recent passes{" "}
            {history.length > 0 && "(" + history.length + ")"}
          </button>
        </div>
      </div>
      <div className="workspace">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generate();
          }}
          autoComplete="off"
        >
          <fieldset className="stack" disabled={busy}>
            <div className="segments">
              <button
                type="button"
                aria-pressed={!direct}
                onClick={() => {
                  setDirect(false);
                  update({});
                }}
              >
                <ShieldCheck /> Masked pass
              </button>
              <button
                type="button"
                aria-pressed={direct}
                onClick={() => {
                  setDirect(true);
                  update({});
                }}
              >
                <Link2 /> Direct UPI
              </button>
            </div>
            <input
              ref={fileInput}
              hidden
              type="file"
              aria-label="QR image"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className={"drop " + (drag ? "drag" : "")}
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void upload(e.dataTransfer.files[0]);
              }}
            >
              <FileUp size={26} />
              <span>
                <b>Upload a UPI QR</b> or drop it here
                <small>PNG, JPG or WebP · Read on your device</small>
              </span>
            </button>
            <div className="pair">
              <label>
                UPI ID
                <input
                  value={draft.vpa}
                  autoCapitalize="none"
                  spellCheck="false"
                  placeholder="name@bank"
                  maxLength={4096}
                  onChange={(e) => {
                    const value = e.target.value;
                    const parsed = /^upi:/i.test(value)
                      ? parseUpi(value)
                      : null;
                    if (parsed) imported(parsed);
                    else update({ vpa: value.trim() });
                  }}
                />
              </label>
              <label>
                Display name
                <input
                  value={draft.alias}
                  maxLength={40}
                  placeholder="Public name"
                  onChange={(e) => update({ alias: e.target.value })}
                />
              </label>
            </div>
            <div className="quick">
              <button
                type="button"
                onClick={() => {
                  if (!validVpa(draft.vpa) || !draft.alias.trim()) {
                    setError(
                      "Enter a valid UPI ID and display name to save a profile.",
                    );
                    return;
                  }
                  setError("");
                  saveProfiles([
                    { alias: draft.alias.trim(), vpa: draft.vpa },
                    ...profiles.filter(
                      (p) =>
                        (p.vpa !== draft.vpa ||
                          p.alias !== draft.alias.trim()) &&
                        (!editing ||
                          p.vpa !== editing.vpa ||
                          p.alias !== editing.alias),
                    ),
                  ]);
                  setEditing(null);
                }}
              >
                <Bookmark />
                {editing ? "Update profile" : "Save profile locally"}
              </button>
              <button type="button" onClick={() => open("Split bill")}>
                <SplitSquareHorizontal />
                Split bill
              </button>
            </div>
            {message && (
              <div role="status" className="notice">
                {message}
              </div>
            )}
            <div className="pair">
              <label>
                Amount (₹)
                <input
                  inputMode="decimal"
                  maxLength={10}
                  placeholder="Any amount"
                  value={draft.amount}
                  onChange={(e) => update({ amount: e.target.value })}
                />
              </label>
              <label>
                Note
                <input
                  maxLength={80}
                  value={draft.note}
                  placeholder="Optional"
                  onChange={(e) => update({ note: e.target.value })}
                />
              </label>
            </div>
            <div className="presets">
              {[100, 250, 500, 1000].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={String(n) === draft.amount}
                  onClick={() => update({ amount: String(n) })}
                >
                  ₹{n}
                </button>
              ))}
            </div>
            {!direct && (
              <div className="pair">
                <label>
                  Expires in
                  <select
                    value={draft.minutes}
                    onChange={(e) =>
                      update({ minutes: Number(e.target.value) })
                    }
                  >
                    {[
                      [5, "5 minutes"],
                      [15, "15 minutes"],
                      [30, "30 minutes"],
                      [60, "1 hour"],
                      [360, "6 hours"],
                      [1440, "24 hours"],
                    ].map(([n, t]) => (
                      <option value={n} key={n}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Use limit
                  <select
                    value={draft.limit}
                    onChange={(e) => update({ limit: Number(e.target.value) })}
                  >
                    {Array.from({ length: 101 }, (_, i) => (
                      <option key={i} value={i}>
                        {i === 0
                          ? "Unlimited"
                          : i === 1
                            ? "Single use"
                            : i + " uses"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <p className="guidance">
              {direct
                ? "Anyone scanning this QR can see your UPI ID. Direct codes cannot expire or be revoked."
                : "Each request to open a UPI app uses one slot and reveals your ID. Payment completion is tracked by your bank."}
            </p>
            <button className="btn submit">
              {busy
                ? "Working…"
                : direct
                  ? "Create direct QR"
                  : "Create masked QR"}{" "}
              <ArrowRight size={19} />
            </button>
          </fieldset>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          {warning && (
            <div role="alert" className="error">
              {warning}
            </div>
          )}
        </form>
        <Output
          revoked={revoked}
          key={
            (current?.token ?? (result ? "direct" : "draft")) + String(revoked)
          }
          draft={draft}
          direct={direct}
          result={result}
          busy={busy}
          manage={manage}
        />
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="panel-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="modal">
          <div className="modal-head">
            <h2 id="panel-title">{panel}</h2>
            <button
              aria-label="Close"
              className="icon-btn"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {panel === "Author" ? (
            <>
              <h3>Harshvardhan Singh</h3>
              <p>@codenameharsh07 · Full-stack developer</p>
              <p>
                Built MaskPay to give people control over how long they share a
                UPI QR.
              </p>
              <div className="quick author">
                <a
                  href="https://github.com/codename-harsh/maskpay"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub ↗
                </a>
                <a
                  href="https://www.linkedin.com/in/codenameharsh07/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  LinkedIn ↗
                </a>
              </div>
            </>
          ) : panel === "Split bill" ? (
            <Split
              initial={draft.amount}
              apply={(amount, limit) => {
                update({
                  amount,
                  limit,
                  note: "Split Bill (" + limit + " way)",
                });
                dialog.current?.close();
              }}
            />
          ) : panel === "Profiles" ? (
            <>
              <p>Saved on this browser. Choose a profile to start a new QR.</p>
              {profiles.length === 0 && (
                <p>
                  Enter an ID and display name, then select Save profile
                  locally.
                </p>
              )}
              {profiles.map((profile, i) => (
                <div className="row" key={i}>
                  <button
                    onClick={() => {
                      setEditing(null);
                      update({
                        ...initial,
                        alias: profile.alias,
                        vpa: profile.vpa,
                      });
                      dialog.current?.close();
                    }}
                  >
                    <b>{profile.alias}</b>
                    {masked(profile.vpa)}
                  </button>
                  <button
                    onClick={() => {
                      setEditing(profile);
                      update({
                        ...initial,
                        alias: profile.alias,
                        vpa: profile.vpa,
                      });
                      dialog.current?.close();
                    }}
                  >
                    Edit
                  </button>
                  <button
                    aria-label={"Delete " + profile.alias}
                    onClick={() => {
                      setEditing(null);
                      saveProfiles(profiles.filter((_, idx) => idx !== i));
                    }}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <p>
                Masked passes created here stay on this browser until expiry.
                Open a pass to share, replace or revoke it.
              </p>
              {history.length === 0 && <p>You have no recent passes.</p>}
              {history.map((pass) => (
                <div key={pass.token} className="row">
                  <button
                    onClick={() => {
                      setEditing(null);
                      setDirect(false);
                      update(initial);
                      show({ pass });
                      dialog.current?.close();
                    }}
                  >
                    <b>
                      {pass.alias} · {rupees(pass.amount)}
                    </b>
                    <span>
                      {pass.masked} · <Clock3 size={13} />{" "}
                      {new Date(pass.expires).toLocaleString()}
                    </span>
                  </button>
                  <ArrowRight />
                </div>
              ))}
            </>
          )}
        </div>
      </dialog>
    </main>
  );
}
