export type Payment = {
  vpa: string;
  alias: string;
  amount: string;
  note: string;
};
export type Settings = Payment & {
  minutes: number;
  limit: number;
  /** Ask the payer for a four-digit code before the UPI ID is released. */
  pin?: boolean;
};
export type Limits = {
  minutes: number;
  limit: number;
  expires: number;
  uses: number;
  serverTime: number;
};

export function validVpa(value: string) {
  return /^[a-z0-9][a-z0-9._-]{1,127}@[a-z][a-z0-9.-]{1,63}$/i.test(value);
}
/** Payers see only the bank handle. Local lists keep two letters as a hint. */
export function masked(value: string, hint = false) {
  const [id, bank] = value.split("@");
  return (hint && id.length > 4 ? id.slice(0, 2) : "") + "••••••@" + bank;
}
export function validAmount(value: string) {
  return /^(0|[1-9]\d{0,6})(\.\d{1,2})?$/.test(value) && Number(value) > 0;
}
export function safeLabel(value: string, max: number) {
  return (
    value.length <= max &&
    !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(
      value,
    )
  );
}
export function parseUpi(input: string): Payment | null {
  const raw = input.trim();
  if (validVpa(raw)) return { vpa: raw, alias: "", amount: "", note: "" };
  if (!/^upi:\/\/pay\?/i.test(raw) || raw.length > 4096) return null;
  const params = new URL(raw).searchParams;
  if (
    ["pa", "pn", "am", "tn", "cu"].some((k) => params.getAll(k).length > 1) ||
    (params.has("cu") && params.get("cu") !== "INR")
  )
    return null;
  const vpa = params.get("pa")?.trim() || "";
  const alias = params.get("pn")?.trim() || "";
  const note = params.get("tn")?.trim() || "";
  const amount = params.get("am") || "";
  if (
    !validVpa(vpa) ||
    (amount && !validAmount(amount) && !/^0(\.0{1,2})?$/.test(amount))
  )
    return null;
  return {
    vpa,
    alias: safeLabel(alias, 40) ? alias : "",
    amount: Number(amount) ? amount : "",
    note: safeLabel(note, 80) ? note : "",
  };
}
export function validate({
  vpa,
  alias,
  amount,
  note,
  minutes,
  limit,
}: Settings) {
  if (!validVpa(vpa)) return "Enter a UPI ID such as name@bank.";
  if (!alias.trim() || !safeLabel(alias, 40))
    return "Choose a display name of up to 40 characters.";
  if (amount && !validAmount(amount))
    return "Enter a positive rupee amount with up to two decimal places.";
  if (!safeLabel(note, 80))
    return "Use a one-line note of up to 80 characters.";
  return limitsIssue(minutes, limit);
}
export function limitsIssue(minutes: number, limit: number) {
  if (!Number.isInteger(limit) || limit < 0 || limit > 100)
    return "Choose a use limit between 1 and 100 or leave it unlimited.";
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    return "Choose a lifetime between one minute and one day.";
  return "";
}
const carried: Record<string, string> = {
  pa: "UPI ID",
  pn: "Name",
  am: "Amount",
  tn: "Note",
  mc: "Merchant code",
  mid: "Merchant ID",
  msid: "Store ID",
  mtid: "Terminal ID",
  tr: "Transaction reference",
  tid: "Transaction ID",
  url: "Web link",
  sign: "Bank signature",
};
/** What anyone could read from this QR. Runs on the device only. */
export function exposure(raw: string) {
  const found: { label: string; value: string }[] = [];
  let phone = false;
  try {
    for (const [name, value] of new URL(raw.trim()).searchParams) {
      const label = carried[name.toLowerCase()];
      if (!label || !value.trim()) continue;
      found.push({ label, value: value.trim().slice(0, 80) });
      if (name.toLowerCase() === "pa") phone = phoneId(value);
    }
  } catch {
    return { found: [], phone: false };
  }
  return { found, phone };
}
export const phoneId = (vpa: string) =>
  /^(\+?91)?[6-9]\d{9}(-\d+)?@/.test(vpa.trim());

export function splitAmount(total: string, people: number, tip: number) {
  if (
    !validAmount(total) ||
    !Number.isInteger(people) ||
    people < 2 ||
    people > 100 ||
    ![0, 5, 10, 15].includes(tip)
  )
    return "";
  const paise = Math.round(Number(total) * 100);
  return (Math.ceil((paise * (100 + tip)) / (100 * people)) / 100).toFixed(2);
}
export function upiUri(
  { vpa, alias, amount, note }: Payment,
  reference: string,
) {
  const params = new URLSearchParams({
    pa: vpa,
    pn: alias,
    cu: "INR",
    tr: reference,
  });
  if (amount) params.set("am", Number(amount).toFixed(2));
  if (note) params.set("tn", note);
  return "upi://pay?" + params.toString().replaceAll("+", "%20");
}
export function rupees(amount: string) {
  if (!amount) return "Open amount";
  const value = Number(amount);
  return (
    "₹" +
    value.toLocaleString("en-IN", {
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}
