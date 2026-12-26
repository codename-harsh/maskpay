import { useSyncExternalStore } from "react";

// Motion is on until the visitor turns it off. The device setting is not used:
// the owner chose this, and the button in the header is always in reach.
const key = "maskpay_motion";
const listeners = new Set<() => void>();
let memory: string | null = null;

function read() {
  try {
    memory = localStorage.getItem(key) ?? memory;
  } catch {
    /* Storage is optional. The choice then lasts for this visit. */
  }
  return memory !== "off";
}
function subscribe(run: () => void) {
  listeners.add(run);
  window.addEventListener("storage", run);
  return () => {
    listeners.delete(run);
    window.removeEventListener("storage", run);
  };
}
export const useMotion = () =>
  useSyncExternalStore(subscribe, read, () => true);
export function setMotion(on: boolean) {
  memory = on ? "on" : "off";
  try {
    localStorage.setItem(key, memory);
  } catch {
    /* See above. */
  }
  listeners.forEach((run) => run());
}
