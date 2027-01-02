"use client";
import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  Bookmark,
  BookmarkPlus,
  ChevronDown,
  LayoutTemplate,
  Zap,
  FileUp,
  History,
  Link2,
  LockKeyhole,
  SplitSquareHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  parseUpi,
  validVpa,
  masked,
  phoneId,
  exposure,
  upiUri,
  rupees,
  validate,
  type Payment,
  type Settings,
} from "@/lib/upi-parser";
import { ApiError, readImage } from "@/lib/browser";
import {
  createPass,
  replacePass,
  revokePass,
  type ManagedPass,
} from "@/lib/pass-client";
import { manageRoom, readRooms, roomsKey, seatsKey } from "@/lib/room-client";
import Output, { type Result } from "./Output";
import Split from "./Split";
import Rooms from "./Rooms";

import {
  Templates,
  readTemplates,
  templatesKey,
  type Template,
} from "./Templates";
import Recent from "./Recent";
import Menu from "./Menu";
import { utrsKey } from "./Claims";
import { CLAIM_GRACE } from "@/lib/claims";

type Profile = { alias: string; vpa: string };
type Panel =
  | "Templates"
  | "Profiles"
  | "Recent passes"
  | "Split bill"
  | "Split rooms"
  | "Privacy";
const profilesKey = "maskpay_personas_v2",
  historyKey = "maskpay_passes_v4";
type Exposed = ReturnType<typeof exposure>;
const initial: Settings = {
  vpa: "",
  alias: "",
  amount: "",
  note: "",
  minutes: 15,
  limit: 0,
  pin: false,
};
const lifetimes: [number, string][] = [
  [5, "5 minutes"],
  [15, "15 minutes"],
  [30, "30 minutes"],
  [60, "1 hour"],
  [360, "6 hours"],
  [1440, "24 hours"],
];
// The width where the QR moves below the form, as in studio.css.
const stacked = () => innerWidth <= 860;
/** Waits a frame, so what React has just shown can be scrolled to. */
const reveal = (selector: string, block: ScrollLogicalPosition) =>
  requestAnimationFrame(() =>
    document.querySelector(selector)?.scrollIntoView({ block }),
  );
function readList<T>(key: string): T[] {
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  return Array.isArray(list) ? list : [];
}
function recent() {
  return readList<ManagedPass>(historyKey).filter(
    (p) =>
      p &&
      p.until + CLAIM_GRACE > Date.now() &&
      typeof p.id === "string" &&
      typeof p.key === "string" &&
      typeof p.sealed === "string" &&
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
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateTitle, setTemplateTitle] = useState("");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [history, setHistory] = useState<ManagedPass[]>([]);
  const [rooms, setRooms] = useState(0);
  // The share worked out in Split bill, when a room starts from there.
  const [share, setShare] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [exposed, setExposed] = useState<Exposed | null>(null);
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
      try {
        setTemplates(readTemplates());
      } catch {
        setWarning("Couldn’t read saved templates on this device.");
      }
      // Old passes used a retired link format and lasted a day at most.
      localStorage.removeItem("maskpay_passes_v3");
      const passes = recent();
      setHistory(passes);
      const open = readRooms();
      setRooms(open.length);
      if (localStorage.getItem(roomsKey))
        localStorage.setItem(roomsKey, JSON.stringify(open));
      if (localStorage.getItem(historyKey) !== JSON.stringify(passes))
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
  useEffect(() => {
    if (!history.length) return;
    const soonest = Math.min(...history.map((p) => p.until));
    const timeout = setTimeout(
      () =>
        setHistory((list) =>
          list.filter((p) => p.until + CLAIM_GRACE > Date.now()),
        ),
      Math.max(0, soonest + CLAIM_GRACE - Date.now() + 100),
    );
    return () => clearTimeout(timeout);
  }, [history]);

  function open(name: Panel, save = false) {
    setSaving(save);
    setShare(null);
    refresh();
    setPanel(name);
    dialog.current?.showModal();
  }
  function saveTemplates(next: Template[]) {
    try {
      localStorage.setItem(templatesKey, JSON.stringify(next));
      if (next.length >= templates.length && next[0])
        setTemplateTitle(next[0].name);
      else if (!next.some((t) => t.name === templateTitle))
        setTemplateTitle("");
      setTemplates(next);
      setMessage("Templates updated on this browser.");
      return true;
    } catch {
      return false;
    }
  }
  function applyTemplate(item: Template, create: boolean) {
    if (busy) return;
    dialog.current?.close();
    setEditing(null);
    setTemplateTitle(item.name);
    setDirect(item.direct);
    // Older templates have no code setting. Do not keep the last draft's.
    update({ ...initial, ...item.settings });
    if (create) void generate(item.settings, item.direct);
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
      const items = recent().filter((p) => p.key !== previous);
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
    // The exposure list belongs to the QR that filled in the last ID.
    if (fields.vpa !== undefined) setExposed(null);
    setDraft((prev) => ({ ...prev, ...fields }));
  }
  function imported(payment: Payment, found: Exposed) {
    setTemplateTitle("");
    setEditing(null);
    update(payment);
    setExposed(found);
    setMessage("QR read on this device. Check the name and amount.");
  }
  async function upload(file?: File) {
    if (!file || busy) return;
    setTemplateTitle("");
    setEditing(null);
    setRevoked(false);
    setExposed(null);
    setBusy(true);
    setResult(null);
    setError("");
    setMessage("");
    try {
      const { payment, exposed: found } = await readImage(file);
      imported(payment, found);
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
    reveal("#output", stacked() ? "start" : "nearest");
  }
  async function generate(source = draft, plain = direct) {
    if (busy) return;
    const settings = {
      ...source,
      vpa: source.vpa.trim(),
      alias: source.alias.trim(),
      note: source.note.trim(),
    };
    const problem = validate(settings);
    setError(problem);
    setMessage("");
    if (problem) return;
    setDraft(settings);
    setBusy(true);
    if (stacked()) reveal("#output", "start");
    try {
      if (plain) {
        show({
          direct: upiUri(
            settings,
            "MP" + crypto.randomUUID().replaceAll("-", "").slice(0, 24),
          ),
        });
      } else {
        const pass = await createPass(settings);
        saveHistory(pass);
        show({ pass });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      reveal(".workspace .error", "center");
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
      if (action === "revoke") {
        await revokePass(current);
        saveHistory(null, current.key);
        setRevoked(true);
        setMessage("Switched off. The old link no longer works.");
      } else {
        const next = await replacePass(current);
        saveHistory(next, current.key);
        show({ pass: next });
        setMessage("Replaced. Share the new QR.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  /** Switch off every pass first. Erasing the keys first would strand them. */
  async function erase() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const results = await Promise.allSettled([
        ...recent().map(revokePass),
        ...readRooms().map((room) => manageRoom(room, "close")),
      ]);
      const failed = results.filter(
        (r) =>
          r.status === "rejected" &&
          !(r.reason instanceof ApiError && r.reason.status === 410),
      ).length;
      if (failed)
        throw Error(
          failed +
            " active passes or rooms could not be switched off. Nothing was erased.",
        );
      for (const key of [
        historyKey,
        roomsKey,
        seatsKey,
        profilesKey,
        templatesKey,
        utrsKey,
      ])
        localStorage.removeItem(key);
      setRooms(0);
      setHistory([]);
      setProfiles([]);
      setTemplates([]);
      setTemplateTitle("");
      setEditing(null);
      update(initial);
      setMessage("Passes and rooms switched off and saved data erased.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      setBusy(false);
      dialog.current?.close();
    }
  }
  const limit = draft.limit
    ? draft.limit + (draft.limit === 1 ? " use" : " uses")
    : "Unlimited uses";
  // What is set stays readable while the options are folded.
  const chosen = [
    ...(direct
      ? []
      : [
          lifetimes.find(([n]) => n === draft.minutes)?.[1],
          limit,
          draft.pin && "4-digit code",
        ]),
    draft.note || (direct && "Add a note"),
  ]
    .filter(Boolean)
    .join(" · ");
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
        <h1>Make a QR</h1>
        <div>
          <button disabled={busy} onClick={() => open("Recent passes")}>
            <History /> Recent passes{" "}
            {history.length > 0 && "(" + history.length + ")"}
          </button>
          <button disabled={busy} onClick={() => open("Split rooms")}>
            <SplitSquareHorizontal /> Split rooms {rooms > 0 && `(${rooms})`}
          </button>
          <Menu label="Saved">
            <button disabled={busy} onClick={() => open("Templates")}>
              <LayoutTemplate /> Templates
            </button>
            <button disabled={busy} onClick={() => open("Profiles")}>
              <Users /> Profiles
            </button>
            <button disabled={busy} onClick={() => open("Privacy")}>
              <Trash2 /> Erase my data
            </button>
          </Menu>
        </div>
      </div>
      {templates.length > 0 && (
        <div className="repeat-strip">
          <span>
            <Zap size={16} />
            Quick create
          </span>
          {templates.slice(0, 3).map((item, i) => (
            <button
              disabled={busy}
              key={item.name + i}
              title={
                "Create " +
                (item.direct ? "direct QR" : "masked pass") +
                " for " +
                item.settings.alias +
                " · " +
                masked(item.settings.vpa, true)
              }
              onClick={() => applyTemplate(item, true)}
            >
              {item.direct ? <Link2 /> : <LockKeyhole />}
              <b>{item.name}</b>
              <span>
                {rupees(item.settings.amount)}
                {item.direct ? " · Direct" : ""}
              </span>
            </button>
          ))}
        </div>
      )}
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
                <LockKeyhole /> Hidden ID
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
              <span className="upload-icon">
                <FileUp size={22} />
              </span>
              <span>
                <b>Upload a UPI QR</b>
                <span className="by-mouse"> or drop it here</span>
                <small>The image never leaves this device.</small>
              </span>
            </button>
            {exposed && exposed.found.length > 0 && (
              <div className="exposed">
                <b>
                  Your old QR shows this to anyone
                  {exposed.phone && ", including your phone number"}
                </b>
                <dl>
                  {exposed.found.map(({ label, value }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <div className="pair identity">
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
                    if (parsed) imported(parsed, exposure(value));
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
            {!exposed && phoneId(draft.vpa) && (
              <p className="guidance">
                This UPI ID is your phone number. Direct UPI would show it to
                everyone who scans.
              </p>
            )}
            <div className="amount">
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
              <button type="button" onClick={() => open("Split bill")}>
                <SplitSquareHorizontal />
                Split bill
              </button>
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
            <details className="options">
              <summary>
                <span>
                  More options
                  <small>{chosen}</small>
                </span>
                <ChevronDown aria-hidden />
              </summary>
              <div className="stack">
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
                        {lifetimes.map(([n, t]) => (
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
                        onChange={(e) =>
                          update({ limit: Number(e.target.value) })
                        }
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
                {!direct && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!draft.pin}
                      onChange={(e) => update({ pin: e.target.checked })}
                    />
                    <span>
                      Ask for a 4-digit code
                      <small>
                        Useful if the QR may be forwarded. Five wrong tries lock
                        it.
                      </small>
                    </span>
                  </label>
                )}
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
            </details>
            <p className="guidance">
              {direct
                ? "Anyone scanning this QR can see your UPI ID. Direct codes cannot expire or be revoked."
                : "Encrypted in this browser. The payer gets your UPI ID only after they continue."}
            </p>
            <button className="btn submit">
              {busy
                ? "Working…"
                : direct
                  ? "Create direct QR"
                  : "Create hidden QR"}{" "}
              <ArrowRight size={19} />
            </button>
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
                {editing ? "Update profile" : "Save profile"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const problem = validate(draft);
                  if (problem) {
                    setError(problem);
                    return;
                  }
                  setError("");
                  open("Templates", true);
                }}
              >
                <BookmarkPlus />
                Save template
              </button>
            </div>
            {message && (
              <div role="status" className="notice">
                {message}
              </div>
            )}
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
            (current?.key ?? (result ? "direct" : "draft")) + String(revoked)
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
        onClose={() => setPanel(null)}
        aria-labelledby="panel-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="modal">
          <div className="modal-head">
            <h2 id="panel-title">
              {panel === "Privacy" ? "Erase my data" : panel}
            </h2>
            <button
              aria-label="Close"
              className="icon-btn"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {panel === "Templates" ? (
            <Templates
              title={templateTitle}
              items={templates}
              direct={direct}
              draft={draft}
              saving={saving}
              use={applyTemplate}
              save={saveTemplates}
              close={() => dialog.current?.close()}
            />
          ) : panel === "Privacy" ? (
            <>
              <p>
                This switches off {history.length || "any"} recent{" "}
                {history.length === 1 ? "pass" : "passes"}
                {rooms > 0 &&
                  ` and ${rooms} split ${rooms === 1 ? "room" : "rooms"}`}{" "}
                made here, then deletes your saved passes, rooms, profiles,
                templates, confirmed UTRs and names you picked in other rooms
                from this browser. You can’t undo it.
              </p>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void erase()}
              >
                {busy ? "Erasing…" : "Switch off and erase"}
              </button>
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
              room={(amount) => {
                setShare(amount);
                setPanel("Split rooms");
              }}
            />
          ) : panel === "Split rooms" ? (
            <Rooms
              start={share !== null}
              draft={{
                vpa: draft.vpa,
                alias: draft.alias,
                note: draft.note,
                amount: share || draft.amount,
              }}
              changed={() => setRooms(readRooms().length)}
            />
          ) : panel === "Profiles" ? (
            <>
              <p>Saved on this browser. Choose a profile to start a new QR.</p>
              {profiles.length === 0 && (
                <p>Enter an ID and display name, then select Save profile.</p>
              )}
              {profiles.map((profile, i) => (
                <div className="row" key={i}>
                  <button
                    onClick={() => {
                      setEditing(null);
                      setTemplateTitle("");
                      update({
                        ...initial,
                        alias: profile.alias,
                        vpa: profile.vpa,
                      });
                      dialog.current?.close();
                    }}
                  >
                    <b>{profile.alias}</b>
                    {masked(profile.vpa, true)}
                  </button>
                  <button
                    onClick={() => {
                      setEditing(profile);
                      setTemplateTitle("");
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
          ) : panel === "Recent passes" ? (
            <Recent
              passes={history}
              select={(pass) => {
                setEditing(null);
                setTemplateTitle("");
                setDirect(false);
                update(initial);
                show({ pass });
                dialog.current?.close();
              }}
            />
          ) : null}
        </div>
      </dialog>
    </main>
  );
}
