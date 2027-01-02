# MaskPay

[Open MaskPay](https://maskpay-umber.vercel.app) · [Launch the studio](https://maskpay-umber.vercel.app/dashboard) · [Build notes](./docs/visuals.md)

MaskPay makes a UPI QR you can switch off. It hides your UPI ID, expires on time and stops when you say so. It is for freelancers, sellers and groups who share a payment QR in chats.

![A tiled QR board with its UPI ID covered in blue](./public/maskpay.jpg)

## Try it

1. Upload, drop or paste a UPI QR in the studio, or type a UPI ID and a display name. The studio lists what the old QR was showing to everyone.
2. Set an amount, a lifetime and a use limit. Optionally ask for a 4-digit code.
3. Select **Create hidden QR**. Save the PNG or copy the link.
4. The payer scans with the phone camera, sees the name, amount and bank handle, and continues to a UPI app. That spends one use.
5. After paying, the payer can tap **I've paid** and send the 12-digit UTR. It appears in the studio. Find it in your bank or UPI app, then choose **Money received** or **Not found**.
6. **Switch off** or **Replace** the pass at any time. **Erase my data** switches off every active pass, then clears this browser.

### Split a bill with friends

1. Open **Split rooms**, type who owes you and how much. Shares can differ.
2. Send the one link to the group. Each friend picks a name, pays in a UPI app and taps **I've paid**, with or without a UTR.
3. Check your bank, then choose **Money received** or **Not found**. **Paid another way** covers cash. **Copy reminder** lists only the people who still owe.

Use a fictional ID such as `demo@invalid` for a demonstration, and stop before authorizing a payment.

## Who sees what

| Person | Can see | Cannot see |
| --- | --- | --- |
| Has a photo of the QR | A web link | The UPI ID, until they open the link and continue |
| Opens the link | Display name, amount, note, bank handle | The UPI ID |
| Continues | The UPI ID. Their app may show the registered name | Other passes |
| Has a split room link | Names, shares, which names are taken. The UPI ID after picking a name | Who has paid, other people's UTRs |
| MaskPay's server | Expiry, limits, use count, number and state of payment claims, number of seats in a room | UPI ID, name, amount, note, 4-digit code, UTR, names in a room |

What this does not do:

- It cannot take back an ID that someone already received.
- It cannot confirm a payment. A UTR is only the payer's claim until the receiver finds it in their bank.
- The hosting provider still sees ordinary request data such as IP addresses.
- The encryption code is served by the same site. Someone who controls the deployment could change it, so the promise covers stored data and logs, not a malicious release.
- A display name is typed by the sender and is not verified.
- A split room cannot check who picks a name. Anyone with the link can take a free one, and the creator can free it again.
- Only the browser that created a room can manage it. Clearing its data gives up control.

## Architecture

Next.js App Router · React · TypeScript · Web Crypto · Upstash Redis · Three.js · GSAP · Lenis · Playwright

```mermaid
sequenceDiagram
  participant C as Creator's browser
  participant API as Next.js API
  participant DB as Redis
  participant P as Payer's browser
  C->>C: Make id and key, encrypt details
  C->>API: id, proof, two encrypted boxes, limits
  API->>DB: Store the record
  API-->>C: Separate owner key
  C-->>P: Link with the key after the # sign
  P->>API: Preview with id and proof
  API-->>P: Encrypted name, amount and note
  P->>API: Continue with receipt and optional code proof
  API->>DB: Conditional write spends one use
  API-->>P: Encrypted UPI ID
  P->>P: Decrypt, validate, open UPI app
```

- **Key in the fragment.** The link is `/pay#id.key`. Browsers do not send the part after `#`, so the key stays out of requests and server logs. HKDF derives separate values for encryption, access and the code. AES-256-GCM binds each box to its id and purpose.
- **Limits stay on the server.** Expiry, revocation, use limits and code attempts are checked against the server clock. A conditional write with the version that was read stops two requests from spending the last use.
- **Safe retries.** Each visit has a random receipt. If a reply is lost, repeating the receipt returns the same box and does not spend another use.
- **Code lockout.** Five wrong codes lock the pass. The count lives in the record, so it holds across server instances.
- **Payment claims.** The payer's browser encrypts the UTR. Only a visit that spent a use can send a claim, one per use. A decision names the exact submission the receiver saw, so a payer cannot swap the number under it. Claims stay open for 30 minutes after expiry. Switching off or replacing a pass deletes them.
- **Split rooms.** A room is one record with up to 20 seats, changed by conditional writes. A write fails only when another one landed first, so a bounded number of retries always gets a full group through. A random key on the friend's device holds the name. Every change gives a seat a new reference, so the creator can only settle or free what was on screen.
- **Local data.** Confirmed UTRs are kept to flag repeats. The payer's tab keeps its receipt, so a reload can continue. Profiles and templates hold the raw UPI ID. Recent passes and split rooms hold the link key and owner key, and a pass also its code. A friend's device keeps its key for each room. Anyone who can use the browser profile can read them.
- **One scene.** The landing page draws 2,802 tiles in three instanced meshes. Scroll position decides where every tile is, so scrolling back replays the film in reverse. Only a passing glint and the pointer add movement of their own. Slow devices lose the counter reflection, then get fewer pixels, fewer shadow updates and, last, a scene drawn on every other frame. Text and a still image appear before any 3D code loads. Without a GPU the still image stays, because drawing the film on the processor froze the page for seconds.

See [design decisions](./docs/decisions.md) and [visual notes](./docs/visuals.md).

## Run locally

Use Node.js 24 and npm. No account or cloud credentials are required for local development.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The in-memory store is for one local server process. Restarting it drops all local passes. For multi-process or hosted workloads, connect Redis.

## Checks

```sh
npm run lint
npm test
npm run build
npm run check
npx playwright install chromium
npm run test:e2e
```

The browser suite decodes the downloaded PNG, compares it with the clipboard, opens the pass as a payer, and checks that no request contains the link key or UPI ID. It also covers payment claims, split rooms, codes and lockout, lost replies, erasing data, motion settings, missing WebGL and the Hindi page. It scans the 3D board itself to prove that it is a working QR. Set `TEST_BROWSER=msedge` to use an installed Microsoft Edge. `TEST_BASE_URL` targets a deployed test environment and creates short-lived sample passes.

## Deployment

The Vercel project `maskpay` tracks [`main`](https://github.com/codename-harsh/maskpay/tree/main). Each push triggers a production build for [maskpay-umber.vercel.app](https://maskpay-umber.vercel.app). [GitHub Actions](https://github.com/codename-harsh/maskpay/actions/workflows/checks.yml) runs the test suite independently. Check both results against the same commit when verifying a release.

Connect an Upstash Redis database and set `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and a random server-only `ENCRYPTION_MASTER_KEY`. The names `KV_REST_API_URL` and `KV_REST_API_TOKEN` also work. Generate a key with `openssl rand -hex 32`. Changing the key makes outstanding records unreadable. Deployments fail closed when storage is missing. Turn eviction off, or a full database would drop live passes. Records are named by environment, so preview and production can share a database. They also share its quota.

Records delete themselves about a day after their claim window closes. The same database counts requests per address and action, so all server instances share one limit. Status polling only counts on its own instance. If counting fails or takes longer than 400 ms, requests are let through.

`GET /api/health` answers `{ "store": "ok" | "down", "quota": "ok" | "high" | "unknown" }`, with status 503 when storage is down. Each instance keeps the answer for a minute. The [Health workflow](https://github.com/codename-harsh/maskpay/actions/workflows/health.yml) asks it every hour and fails when storage is down. Once a day it also fails when over 60% of the free monthly quota is used. The plan size is `QUOTA` in `src/lib/redis.ts`.

Before opening a large campaign, monitor storage quotas and test the UPI handoff with your target mobile apps. Never log request bodies, owner keys or complete pass links in analytics.

### API

Every action is `POST /api/pass/<action>` with a JSON body holding `id` and `proof`.

| Action | Extra fields | Purpose |
| --- | --- | --- |
| `create` | `card`, `vpa`, optional `pin`, `minutes`, `limit` | Store a pass. A zero limit means unlimited |
| `preview` | | Return the encrypted card without spending a use |
| `use` | `receipt`, optional `pin` | Spend a use and return the encrypted UPI ID |
| `claim` | `receipt`, `box` | Send or correct an encrypted UTR |
| `status` | `receipt` | Read the state of your own claim |
| `events` | `ownerKey` | Read the use count, lock state and claims |
| `resolve` | `ownerKey`, `ref`, `state` | Mark a claim `received` or `missing` |
| `rotate` | `ownerKey`, `nextProof`, `card`, `vpa`, optional `pin` | Replace the key and restart the limits |
| `revoke` | `ownerKey` | Switch the pass off and delete its boxes |

Split rooms use `POST /api/room/<action>` in the same way.

| Action | Extra fields | Purpose |
| --- | --- | --- |
| `create` | `card`, `vpa`, `seats`, `days` | Store a room for 1, 3 or 7 days |
| `view` | `key` | Read the encrypted card, taken seats and your own state |
| `take` | `key`, `seat` | Hold a seat and get the encrypted UPI ID |
| `leave` | `key` | Give up a seat before claiming |
| `paid` | `key`, `box` | Say you paid. The box holds an encrypted UTR or is empty |
| `manage` | `ownerKey` | Read every seat |
| `settle` | `ownerKey`, `seat`, `ref`, `state` | Mark a seat `received` or `missing` |
| `free` | `ownerKey`, `seat`, `ref` | Empty a seat and lock out its device |
| `close` | `ownerKey` | Close the room and delete its boxes |

Older `/pay/<token>` links are retired. They lasted at most one day.

## Author

Built by [Harshvardhan Singh](https://www.linkedin.com/in/codenameharsh07/) · [GitHub](https://github.com/codename-harsh) · [MIT license](./LICENSE)
