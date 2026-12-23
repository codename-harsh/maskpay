import Link from "next/link";
import { CircleHelp } from "lucide-react";
import { Brand, Footer } from "@/components/Brand";
import Studio from "@/components/studio/Studio";
import { PauseMotion } from "@/components/landing/Controls";
import "./studio.css";

export const metadata = {
  title: "QR studio",
  alternates: { canonical: "/dashboard" },
};
export default function Dashboard() {
  return (
    <div className="studio">
      <header className="wrap">
        <Brand />
        <nav className="studio-links">
          <PauseMotion />
          <Link href="/#faq">
            <CircleHelp size={17} /> Help & privacy
          </Link>
        </nav>
      </header>
      <Studio />
      <Footer />
    </div>
  );
}
