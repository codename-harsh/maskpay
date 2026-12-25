import Landing from "@/components/landing/Landing";

export const metadata = {
  title: { absolute: "MaskPay — ऐसा UPI QR जिसे आप बंद कर सकें" },
  description:
    "ऐसा QR भेजें जो आपकी UPI ID छिपाए, समय पर ख़त्म हो और आपके कहने पर रुक जाए।",
  alternates: { canonical: "/hi", languages: { en: "/", hi: "/hi" } },
};
export default function Hindi() {
  return <Landing lang="hi" />;
}
