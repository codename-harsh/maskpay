"use client";
import { usePathname } from "next/navigation";

/**
 * AppShell — both "/" and "/dashboard" render their own full-page layouts
 * (header, main, footer) so we pass children straight through on those routes.
 * Any future route that needs the global chrome will get it automatically.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Routes with self-contained layouts — no global wrapper needed
  const isSelfContained = pathname === "/" || pathname === "/dashboard";

  if (isSelfContained) return <>{children}</>;

  // Fallback global wrapper for any other routes (e.g. /pay/[token])
  return (
    <main style={{ minHeight: "100svh", background: "#09090B", color: "#F4F4F5" }}>
      {children}
    </main>
  );
}
