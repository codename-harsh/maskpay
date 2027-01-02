import { Check, Copy } from "lucide-react";

/** Turns into a tick after copying. The message below says it in words. */
export default function CopyIcon({ done }: { done: boolean }) {
  return done ? <Check className="copied" size={17} /> : <Copy size={17} />;
}
