import { useEffect, useState } from "react";
import { currentRoute, leaveRoute } from "@/lib/browser";
import type { Claim } from "@/lib/claims";
import type { ManagedPass } from "@/lib/pass-client";
import { proof } from "@/lib/seal";
import { pace } from "@/lib/usePoll";

export function timer(seconds: number) {
  const parts = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  return parts
    .slice(seconds >= 3600 ? 0 : 1)
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

type Snapshot = {
  uses: number;
  limit: number;
  expires: number;
  serverTime: number;
  locked?: boolean;
  claims?: Claim[];
};

// Callers key each preview by token. A replacement gets a fresh clock and count.
export function usePassStatus(pass: ManagedPass | null, interval = 6000) {
  const [state, setState] = useState(() => ({
    uses: pass?.uses ?? 0,
    limit: pass?.limit ?? 0,
    seconds: pass
      ? Math.max(0, Math.ceil((pass.until - Date.now()) / 1000))
      : 0,
    sync: "checking" as "checking" | "live" | "retrying" | "closed",
    closed: "",
    locked: false,
    claims: [] as Claim[],
  }));
  useEffect(() => {
    if (!pass) return;
    const { id, key, ownerKey } = pass;
    let deadline = pass.until;
    let disposed = false;
    let stopped = false;
    let pending = false;
    let failures = 0;
    let touched = Date.now();
    let next: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    const remaining = () =>
      Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const tick = () => {
      if (document.hidden || stopped) return;
      const seconds = remaining();
      setState((s) => (s.seconds === seconds ? s : { ...s, seconds }));
    };
    const clock = setInterval(tick, 1000);
    function stop() {
      stopped = true;
      clearInterval(clock);
      clearTimeout(next);
    }
    async function refresh() {
      if (pending || document.hidden || disposed || stopped) return;
      pending = true;
      clearTimeout(next);
      controller = new AbortController();
      // Replies take well under a second. Give up early once, then allow for a
      // slow network, or it could never finish a request.
      let stalled = false;
      const credentials = currentRoute();
      const timeout = setTimeout(
        () => {
          stalled = true;
          controller?.abort();
        },
        failures ? 10000 : 5000,
      );
      try {
        const response = await fetch("/api/pass/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            proof: await proof({ id, key }),
            ownerKey,
          }),
          credentials,
          signal: controller.signal,
          cache: "no-store",
        });
        if (
          response.status === 410 ||
          response.status === 403 ||
          response.status === 404
        ) {
          const body = await response.json();
          if (disposed) return;
          stop();
          setState((s) => ({
            ...s,
            sync: "closed",
            closed: body.error || "This pass is no longer available.",
            seconds: 0,
          }));
          return;
        }
        if (!response.ok) throw new Error("Status unavailable");
        const data: Snapshot = await response.json();
        if (disposed) return;
        if (
          !Number.isInteger(data.uses) ||
          !Number.isInteger(data.limit) ||
          !Number.isFinite(data.expires) ||
          !Number.isFinite(data.serverTime)
        )
          throw new Error("Invalid status");
        // The browser clock can differ from the clock enforcing expiry.
        deadline = Date.now() + data.expires - data.serverTime;
        failures = 0;
        setState({
          uses: data.uses,
          limit: data.limit,
          seconds: remaining(),
          sync: "live",
          closed: "",
          locked: !!data.locked,
          claims: data.claims ?? [],
        });
      } catch {
        if (disposed) return;
        failures++;
        if (stalled) leaveRoute(credentials);
        setState((s) => ({ ...s, sync: "retrying" }));
      } finally {
        clearTimeout(timeout);
        pending = false;
        // The first stalled request already used up the wait, so ask again now.
        const wait =
          stalled && failures === 1
            ? 0
            : failures
              ? Math.min(60000, interval * 2 ** failures)
              : pace(interval, touched);
        if (!disposed && !stopped && !document.hidden)
          next = setTimeout(refresh, wait);
      }
    }
    function resume() {
      touched = Date.now();
      clearTimeout(next);
      tick();
      void refresh();
    }
    void refresh();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      disposed = true;
      stop();
      controller?.abort();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [pass, interval]);
  const exhausted = !!pass && state.limit > 0 && state.uses >= state.limit;
  const expired =
    !!pass &&
    state.seconds === 0 &&
    (!state.closed || state.closed.includes("expired"));
  const reason =
    state.closed ||
    (state.locked
      ? "Locked after five wrong codes."
      : exhausted
        ? "This pass has reached its use limit."
        : expired
          ? "This pass has expired."
          : "");
  return { ...state, exhausted, expired, reason };
}
