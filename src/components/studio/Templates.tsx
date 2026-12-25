import { useState } from "react";
import {
  Check,
  FilePenLine,
  LayoutTemplate,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import { masked, rupees, validate, type Settings } from "@/lib/upi-parser";

export type Template = { name: string; settings: Settings; direct: boolean };
export const templatesKey = "maskpay_templates_v1";

export function templateName(settings: Settings) {
  return (settings.note.trim() || settings.alias.trim()).slice(0, 36);
}

// Older drafts had no title. Keep them usable and discard malformed rows.
export function readTemplates() {
  const list: unknown = JSON.parse(localStorage.getItem(templatesKey) || "[]");
  if (!Array.isArray(list)) return [];
  const valid: Template[] = [];
  for (const row of list) {
    if (!row || typeof row.direct !== "boolean" || !row.settings) continue;
    const { vpa, alias, note, amount, minutes, limit } = row.settings;
    if (![vpa, alias, note, amount].every((item) => typeof item === "string"))
      continue;
    const settings: Settings = { vpa, alias, note, amount, minutes, limit };
    if (row.settings.pin === true) settings.pin = true;
    if (validate(settings)) continue;
    const name =
      typeof row.name === "string" && row.name.trim()
        ? row.name.trim().slice(0, 36)
        : templateName(settings);
    valid.push({ name, settings, direct: row.direct });
  }
  return valid;
}

type Props = {
  title: string;
  items: Template[];
  draft: Settings;
  direct: boolean;
  saving: boolean;
  save: (items: Template[]) => boolean;
  use: (item: Template, create: boolean) => void;
  close: () => void;
};
export function Templates({
  title,
  items,
  draft,
  direct,
  saving,
  save,
  use,
  close,
}: Props) {
  const [name, setName] = useState(title || templateName(draft));
  const [deleting, setDeleting] = useState<number | null>(null);
  const [error, setError] = useState("");
  const problem = validate(draft);
  const match = items.find(
    (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
  );
  function persist(next: Template[]) {
    setError("");
    if (save(next)) return true;
    setError("Couldn’t save changes. Check browser storage.");
    return false;
  }
  return (
    <>
      <p>
        Templates store your UPI ID, amount, note and settings on this browser.
        Only save them on a device you trust.
      </p>
      {!problem ? (
        <form
          className="template-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const next = {
              name: name.trim(),
              settings: {
                ...draft,
                alias: draft.alias.trim(),
                note: draft.note.trim(),
              },
              direct,
            };
            if (persist([next, ...items.filter((t) => t !== match)])) close();
          }}
        >
          <label>
            Template name
            <input
              autoFocus={saving}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Canteen lunch"
              maxLength={36}
              required
            />
          </label>
          <span>
            {draft.alias} · {masked(draft.vpa, true)} · {rupees(draft.amount)} ·{" "}
            {direct ? "Direct UPI" : draft.minutes + " min"}
          </span>
          <button className="btn" disabled={!name.trim()}>
            {match ? <Check size={16} /> : <Plus size={16} />}
            {match ? "Update template" : "Save current draft"}
          </button>
        </form>
      ) : (
        <p>Fill in a UPI ID and display name to save a template.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {items.length > 0 && (
        <h3 className="library-title">
          <LayoutTemplate size={16} /> Saved templates
        </h3>
      )}
      {items.map((t, i) => (
        <div className="saved-row" key={t.name + i}>
          <div>
            <b>{t.name}</b>
            <strong>{rupees(t.settings.amount)}</strong>
          </div>
          <p>
            {t.settings.alias} · {masked(t.settings.vpa, true)} ·{" "}
            {t.direct
              ? "Direct UPI · ID visible"
              : t.settings.minutes +
                " min · " +
                (t.settings.limit || "Unlimited") +
                " uses" +
                (t.settings.pin ? " · Code" : "")}
          </p>
          {deleting === i ? (
            <div className="saved-actions">
              <button onClick={() => setDeleting(null)}>Cancel</button>
              <button
                className="danger"
                onClick={() => {
                  if (persist(items.filter((_, index) => i !== index)))
                    setDeleting(null);
                }}
              >
                Confirm delete
              </button>
            </div>
          ) : (
            <div className="saved-actions">
              <button onClick={() => use(t, true)}>
                <Zap size={15} />
                Create {t.direct ? "direct QR" : "pass"}
              </button>
              <button onClick={() => use(t, false)}>
                <FilePenLine size={15} />
                Load draft
              </button>
              <button
                aria-label={"Delete template " + t.name}
                onClick={() => setDeleting(i)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}
