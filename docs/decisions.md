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

## A UTR is a claim, not proof

- **Context:** receivers want to match a payment to a pass, but a 12-digit number is easy to invent.
- **Choice:** the payer sends an encrypted UTR and the receiver confirms it from their own bank. See `src/lib/claims.ts`.
- **Rejected:** showing "paid" as soon as a UTR is entered, which would help fraud. A payment gateway, which needs a merchant account for each receiver.
- **Cost:** checking is manual. Repeats are flagged only in the browser that confirmed the first one.

## Plain Three.js with GSAP and Lenis

- **Context:** one scene driven by scroll, loaded after the text.
- **Choice:** two instanced meshes. GSAP smooths the scroll position and reveals headings. Lenis smooths wheel input.
- **Rejected:** React Three Fiber, which added a second renderer for a scene with no React state. Vanta, which would run a second WebGL canvas behind the first. Vite, which would mean replacing working API routes and static pages.
- **Cost:** disposal and resizing are handled by hand in `src/components/landing/board.ts`.
