import QRCode from "qrcode";

const site = "https://maskpay-umber.vercel.app/";
// Same version, so every code fills the same tiles. The person is fictional.
const make = (text: string) =>
  Array.from(
    QRCode.create(text, { version: 4, errorCorrectionLevel: "M" }).modules.data,
    (bit) => (bit ? 0 : 1),
  ).join("");
export const codes = {
  direct: make("upi://pay?pa=asha.rao@upi&pn=Asha%20Rao&cu=INR"),
  masked: make(site + "#how"),
  yours: make(site + "dashboard"),
};
export type Codes = typeof codes;
