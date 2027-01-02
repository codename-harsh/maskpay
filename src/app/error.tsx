"use client";

import { usePathname } from "next/navigation";
import Stopped from "@/components/Stopped";

// The error itself is not shown or sent anywhere. It could hold payment details.
export default function PageError() {
  return <Stopped path={usePathname()} />;
}
