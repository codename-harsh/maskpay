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
export const write = (id: string, data: RecordData, etag?: string) =>
  save(
    place(id),
    data,
    // Cleanup runs at midnight UTC. One day could cut off the claims of a
    // 24-hour pass, which stay open for 30 minutes after it expires.
    { expires: data.expires + CLAIM_GRACE, ttlDays: 2 },
    etag,
  );
