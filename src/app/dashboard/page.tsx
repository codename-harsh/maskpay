import Link from "next/link";
import { CircleHelp } from "lucide-react";
import { Brand, Footer } from "@/components/Brand";
import Studio from "@/components/studio/Studio";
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
        <Link href="/#faq">
          <CircleHelp size={17} /> Help & privacy
        </Link>
      </header>
      <Studio />
      <Footer />
    </div>
  );
}
