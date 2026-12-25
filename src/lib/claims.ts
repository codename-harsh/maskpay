// A claim is the payer saying "I've paid", with the UTR as a reference to look
// up. It is never proof. Only the receiver, checking their bank, can settle it.

export type ClaimState = "waiting" | "received" | "missing";
export type Claim = {
  /** New on every submission, so a decision applies to the number that was seen. */
  ref: string;
  /** The UTR, encrypted in the payer's browser. */
  box: string;
  at: number;
  state: ClaimState;
};

/** People often return from the UPI app just after a short pass expires. */
export const CLAIM_GRACE = 30 * 60000;

export const validUtr = (value: string) => /^\d{12}$/.test(value);
