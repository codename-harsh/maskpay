import { useSyncExternalStore } from "react";

// Motion is on unless the visitor, or their device setting, says otherwise.
const key = "maskpay_motion";
const listeners = new Set<() => void>();
const query = "(prefers-reduced-motion: reduce)";
let memory: string | null = null;

function read() {
  try {
    memory = localStorage.getItem(key) ?? memory;
  } catch {
    /* Storage is optional. The choice then lasts for this visit. */
  }
  return memory ? memory === "on" : !matchMedia(query).matches;
}
function subscribe(run: () => void) {
  const media = matchMedia(query);
  listeners.add(run);
  media.addEventListener("change", run);
  window.addEventListener("storage", run);
  return () => {
    listeners.delete(run);
    media.removeEventListener("change", run);
    window.removeEventListener("storage", run);
  };
}
export const useMotion = () =>
  useSyncExternalStore(subscribe, read, () => true);
/** True while only the device setting keeps motion off. */
export const useCalmDevice = () =>
  useSyncExternalStore(
    subscribe,
    () => !read() && !memory,
    () => false,
  );
export function setMotion(on: boolean) {
  memory = on ? "on" : "off";
  try {
    localStorage.setItem(key, memory);
  } catch {
    /* See above. */
  }
  listeners.forEach((run) => run());
}
