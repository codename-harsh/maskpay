import Landing from "@/components/landing/Landing";

export const metadata = {
  alternates: { canonical: "/", languages: { en: "/", hi: "/hi" } },
};
export default function Home() {
  return <Landing lang="en" />;
}
