# MaskPay

[Open MaskPay](https://maskpay-umber.vercel.app) · [Launch the studio](https://maskpay-umber.vercel.app/dashboard) · [Build notes](./docs/visuals.md)

MaskPay turns a UPI payment QR or ID into a short-lived, revocable web pass. A freelancer can share a time-limited request with a client, or a group can split a bill and reuse one QR for several handoffs.

![MaskPay landing page with an interactive QR card over a midnight skyline](./public/maskpay.jpg)

## Try it

1. Upload, drop or paste a UPI QR image in the studio. Alternatively, type a UPI ID and a public display name.
2. Review the recipient. Set an amount or use **Split bill**. Choose a lifetime and a use limit.
3. Select **Create masked QR**. Save a printable PNG or copy the link.
4. Scan with a phone camera. The preview shows the display name, amount and masked ID. Continuing to a UPI app consumes one use.
5. Reopen **Recent passes** in the creator's browser to replace or revoke a pass.
6. Select **Save template** and name a recurring request. **Quick create** generates a fresh QR with one tap. **Templates** also lets you load and edit a draft.

The studio counts successful requests for a UPI link. Opening the preview leaves the count unchanged. The selected pass checks for updates every six seconds, and the three visible recent passes refresh every fifteen seconds. Polling pauses in background tabs. The countdown uses the server’s expiry and current time.

For a local demonstration, use a fictional ID such as `demo@invalid` and stop before authorizing any payment.

## What masking protects

| Property | Masked pass | Direct UPI |
| --- | --- | --- |
| QR contents | Opaque web link | UPI URI including the full payment ID |
| Scanner | Phone camera or web QR reader | UPI app |
| Payment data | Encrypted server record with a bounded lifetime | Generated in the browser |
| Access controls | Expiry, optional use limit, replacement and revocation | None |

A valid link lets anyone request the payment ID. A payer may also see the registered name in their UPI app. Expiry and revocation stop future handoffs through MaskPay. They cannot erase an ID or URI already obtained by someone else. A display name comes from the pass creator. Verify the recipient and amount in the payment app.

MaskPay rebuilds a request from the address, display name, amount and note. It does not preserve merchant signatures or invoice-specific fields. The amount is a prefill. **Read aloud** speaks the request on demand. Only your bank or payment app can confirm that money arrived.

## Architecture

Next.js App Router · React · TypeScript · private Vercel Blob · Canvas · CSS 3D · Playwright

```mermaid
sequenceDiagram
  participant C as Creator
  participant UI as Studio
  participant API as Next.js
  participant DB as Private Blob
  participant P as Payer
  C->>UI: QR image or UPI ID
  UI->>UI: Decode locally and review
  UI->>API: Validated payment fields and limits
  API->>DB: Create encrypted record
  API-->>UI: Share token and separate owner key
  UI-->>P: QR or link with share token only
  P->>API: Open preview
  API-->>P: Masked payment details
  P->>API: Request a handoff
  API->>DB: Read latest state and conditionally advance count
  API-->>P: UPI URI only after a successful update
  UI->>API: Replace or revoke with owner key
  API->>DB: Conditional update invalidates old link
```

- The browser decodes images with jsQR. Only the reviewed fields go to the server when creating a masked pass. Direct QR creation stays local.
- The share token has a random record ID and a random share secret. The server stores hashes of the share and management secrets inside the encrypted record. AES-256-GCM binds each record to its ID. The encryption key stays in the server environment.
- Every handoff checks the server clock, revocation, secret and use limit. A conditional write with the current ETag prevents two simultaneous requests from spending the last use. A busy record can return HTTP 409. The server bypasses the Blob CDN cache on reads.
- Passes last at most 24 hours. Blob cleanup is scheduled for one day after the last write, rounded to UTC midnight. Server expiry takes effect before physical deletion.
- Opt-in profiles and templates contain the raw UPI ID in browser storage. Recent passes include management keys and public pass data. They are pruned on subsequent studio access. Anyone with access to the browser profile can manage them. Clearing browser data removes local control. It does not revoke an existing link.
- The landing page uses layered 3D transforms, pointer tracking, a four-stage scroll walkthrough and a canvas particle animation. The studio renders real payment codes with a four-module quiet zone.

## Run locally

Use Node.js 24 and npm. No account or cloud credentials are required for local development.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The in-memory store is for one local server process. Restarting it drops all local passes. For multi-process or hosted workloads, connect private storage.

## Checks

```sh
npm run lint
npm test
npm run build
npm run check
npx playwright install chromium
npm run test:e2e
```

The browser suite imports a generated fixture, decodes the actual downloaded PNG, compares it with the clipboard, opens the pass in another browser context and exercises the management controls. It also covers the mobile split flow, reduced motion and invalid input. Set `TEST_BROWSER=msedge` to use an installed Microsoft Edge. `TEST_BASE_URL` targets a deployed test environment and creates short-lived sample passes.

## Deployment

The Vercel project `maskpay` tracks [`main`](https://github.com/codename-harsh/maskpay/tree/main). Each push triggers a production build for [maskpay-umber.vercel.app](https://maskpay-umber.vercel.app). [GitHub Actions](https://github.com/codename-harsh/maskpay/actions/workflows/checks.yml) runs the test suite independently. Check both results against the same commit when verifying a release.

Connect a **private** Vercel Blob store and configure `BLOB_READ_WRITE_TOKEN` and a random server-only `ENCRYPTION_MASTER_KEY` in the same environment. Generate a key with `openssl rand -hex 32`. Changing the key makes outstanding records unreadable. Keep the same key across deployments that share storage. Vercel deployments fail closed when storage is missing.

The current burst guard operates per server instance. Before opening a large campaign, configure distributed rate limits at the edge, monitor storage quotas and test the UPI handoff with your target mobile apps. Never log request bodies, owner keys or complete pass links in analytics.

### API

| Request | Purpose |
| --- | --- |
| `POST /api/qr/generate` | Accepts `vpa`, `alias`, optional string `amount` and `note`, integer `minutes` and `limit`. A zero limit means unlimited handoffs. |
| `GET /api/resolve/[token]` | Preview without consuming a use |
| `POST /api/resolve/[token]` | Consume a use and return a UPI URI |
| `POST /api/qr/rotate` | Replace a pass with `token` and `ownerKey` |
| `POST /api/qr/revoke` | Disable a pass with `token` and `ownerKey` |
| `POST /api/events` | Read the pass's aggregate use count with `token` and `ownerKey` |

Legacy links that trusted payment fields in the query string are retired. Recreate them in the studio. External integrations must use the current request and response formats.

## Author

Built by [Harshvardhan Singh](https://www.linkedin.com/in/codenameharsh07/) · [GitHub](https://github.com/codename-harsh) · [MIT license](./LICENSE)
