import { CLAIM_GRACE, type Claim } from "./claims";
import { load, save, type Place } from "./store";

// card and vpa are encrypted in the creator's browser. The server holds no key.
export type RecordData = {
  card: string;
  vpa: string;
  pinHash: string;
  minutes: number;
  limit: number;
  expires: number;
  uses: number;
  misses: number;
  receipts: string[];
  claims: (Claim & { receipt: string })[];
  ownerHash: string;
  proofHash: string;
  revoked: boolean;
};
const place = (id: string): Place => ({ folder: "passes", id, scope: id });

export const read = (id: string) => load<RecordData>(place(id));
// The read version is required on updates, including revoke and rotate.
// Claims stay open for a while after a pass expires. The extra day lets an old
// link say "expired" instead of "not available".
export const write = (id: string, data: RecordData, version?: string) =>
  save(place(id), data, data.expires + CLAIM_GRACE + 86400000, version);
