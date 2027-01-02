# Design decisions

## Encrypt in the browser and keep the key in the URL fragment

- **Context:** the server could decrypt every UPI ID, and share secrets appeared in request paths.
- **Choice:** the creator's browser encrypts. The key travels after `#`, which browsers do not send. The server checks limits on data it cannot read. See `src/lib/seal.ts` and `src/lib/passes.ts`.
- **Rejected:** server-side encryption alone. It protects stored files but not against the server or its logs.
- **Cost:** the server cannot validate UPI IDs, so the payer's browser does. A lost link cannot be recovered. A malicious deployment could still ship different code.

## Receipts for safe retries

- **Context:** a lost reply burned a single-use pass.
- **Choice:** a random receipt per visit. A repeated receipt returns the same result.
- **Rejected:** counting on a second confirmation request. That confirmation can be lost too, and a payer could skip it.
- **Cost:** up to 100 hashes per record.

## Lock a pass after five wrong codes

- **Context:** four digits are easy to guess without a limit.
- **Choice:** count misses in the pass record with a conditional write.
- **Rejected:** only limiting by IP. It is per server instance and easy to spread out.
- **Cost:** someone with the link can lock it on purpose. The creator can replace the pass.

## Share request limits through Redis, and fail open

- **Context:** each server instance counted requests alone, so more instances meant a higher limit.
- **Choice:** a fixed one-minute window per address and action in Redis. One script adds and sets the expiry together. The address is stored as a keyed hash. See `src/lib/limiter.ts`.
- **Rejected:** Vercel Firewall, which gives a free project one rule and counts each region separately. Counting in Blob, which has no atomic add and needs retries under load.
- **Cost:** one more service and a network call on each counted request. If Redis is down, only the limit on each instance is left. A fixed window lets through up to twice the limit around its edge.

## Leave a dead connection by changing credentials mode

- **Context:** when a network link dropped silently, the browser sent every retry down the same dead HTTP/2 connection. The studio missed updates for 45 seconds in a test.
- **Choice:** after a timeout, requests switch between `same-origin` and `omit`. Browsers keep these on separate connections, so the retry opens a new one. See `src/lib/browser.ts`.
- **Rejected:** only retrying sooner, which was tried and stalled again on the same connection.
- **Cost:** it relies on how browsers pool connections and was only measured in Chromium. The API must never depend on cookies.

## A UTR is a claim, not proof

- **Context:** receivers want to match a payment to a pass, but a 12-digit number is easy to invent.
- **Choice:** the payer sends an encrypted UTR and the receiver confirms it from their own bank. See `src/lib/claims.ts`.
- **Rejected:** showing "paid" as soon as a UTR is entered, which would help fraud. A payment gateway, which needs a merchant account for each receiver.
- **Cost:** checking is manual. Repeats are flagged only in the browser that confirmed the first one.

## Store records in Redis instead of Blob

- **Context:** the free Blob plan allows 2,000 writes in 30 days, and setting an expiry counts as a second write. That is about 1,000 saves. On 2026-12-30 the limit was used up, and every pass and room stopped working.
- **Choice:** the Redis database already used for request limits, with 500,000 free commands a month. One script compares the version and writes, so two writers cannot overwrite each other. Records expire on their own. See `src/lib/store.ts`.
- **Rejected:** a paid Blob plan. Postgres, which fits but adds a service, a schema and a cleanup job. Waiting 30 days for the limit to reset.
- **Cost:** open pages use the same quota when they poll, so a page that nobody touched for five minutes asks less often. Requests over the quota fail. Records in Blob were not moved, because it refused reads.

## Count store usage by sampling, and warn through GitHub

- **Context:** the last quota ran out without a warning, and the site was down until someone tried it.
- **Choice:** about one in fifty commands adds fifty to a daily count. `/api/health` writes and reads a real record and adds up 31 days. A scheduled GitHub workflow asks it every hour, and GitHub emails when a run fails. The quota is judged once a day, from 60%.
- **Rejected:** counting every command, which would more than double them. The Upstash management API, which needs another secret that can change the account. A monitoring service, which is one more account.
- **Cost:** the count is an estimate and starts on the day it was released. GitHub may start runs late, and pauses schedules after 60 days without activity in the repository. Someone who floods the public API can still use up the quota.

## Keep a split room in one record

- **Context:** up to 20 friends change the same room, sometimes at the same moment.
- **Choice:** one encrypted record with a seat per name and conditional writes. Each friend writes once per step, so 25 tries always get through. See `src/lib/rooms.ts`.
- **Rejected:** one Redis field per seat, which avoids clashes but would show the server's store which seats are taken. One record per seat, which needs up to 20 reads per check.
- **Cost:** with 20 people at once, the slowest request took 5.9 s in a simulation with 60 to 180 ms per storage call. The first person to pick a name holds it, so the creator must sort out a wrong pick.

## Keep 500 receipts on a pass

- **Context:** a pass remembered 100 receipts, so on an unlimited pass the earliest payers could no longer send a UTR.
- **Choice:** keep 500 in the same record.
- **Rejected:** a separate file per payer, which adds reads and cleanup for a rare case.
- **Cost:** about 35 KB for a very busy pass, rewritten on each use. A pass still accepts at most 100 claims.

## Plain Three.js with GSAP and Lenis

- **Context:** one scene driven by scroll, loaded after the text.
- **Choice:** three instanced meshes. GSAP smooths the scroll position and reveals headings. Lenis smooths wheel input.
- **Rejected:** React Three Fiber, which added a second renderer for a scene with no React state. Vanta, which would run a second WebGL canvas behind the first. Vite, which would mean replacing working API routes and static pages.
- **Cost:** disposal and resizing are handled by hand in `src/components/landing/board.ts`.

## Tile flight as a function of scroll

- **Context:** the first film only turned tiles in place and felt static.
- **Choice:** each tile's position is calculated from the scroll position and a fixed random seed. No physics state is stored, so any point can be reached directly and in reverse.
- **Rejected:** a physics engine, which cannot run backwards from a scroll position and adds weight.
- **Cost:** falling is an approximation. Per-frame values must stay off CSS variables: one on the film container restyled all its text and cost more than the 3D code.

## Motion on by default

- **Context:** with the device setting respected, the page looked static to its owner, whose Windows animations are off.
- **Choice:** motion always starts on. The header button turns it off and is remembered.
- **Rejected:** starting calm with a button to play the film.
- **Cost:** people who ask their device for less motion see the film until they switch it off. This goes against the usual accessibility advice.
