import Link from "next/link";
import { Brand, Footer } from "@/components/Brand";
import MotionSwitch from "@/components/MotionSwitch";
import Studio from "@/components/studio/Studio";
import "./studio.css";

export const metadata = {
  title: "Make a QR",
  alternates: { canonical: "/dashboard" },
};
export default function Dashboard() {
  return (
    <div className="studio">
      <header className="wrap studio-nav">
        <Brand />
        <MotionSwitch labels={["Motion on", "Motion off"]} />
        <Link href="/#who">Who sees what</Link>
      </header>
      <Studio />
      <Footer />
    </div>
  );
}
