import { parseUpi, rupees } from "./upi-parser";
import mark from "./mark.json";

export async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(
    url,
    body === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Please try again.");
  return data;
}
export async function readImage(file: File) {
  if (
    !["image/png", "image/webp", "image/jpeg"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("Choose a PNG, JPG or WebP image up to 10 MB.");
  const { default: jsQR } = await import("jsqr");
  const image = await createImageBitmap(file).catch(() => {
    throw Error("Couldn’t open this image. Try a screenshot.");
  });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.floor(image.width * scale));
    canvas.height = Math.max(1, Math.floor(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx)
      throw Error("Image decoding unavailable. Enter the UPI ID instead.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const result = jsQR(data, width, height);
    if (!result)
      throw Error("No QR detected. Crop closer to the code and retry.");
    const payment = parseUpi(result.data);
    if (!payment)
      throw Error(
        "Use a UPI payment QR with one recipient, or enter the ID manually.",
      );
    return payment;
  } finally {
    image.close();
  }
}

export async function poster(
  value: string,
  alias: string,
  amount: string,
  expires?: number,
  id?: string,
) {
  const QRCode = await import("qrcode");
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 1320;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Image download unavailable.");
  const gradient = ctx.createLinearGradient(0, 0, 1000, 1320);
  gradient.addColorStop(0, "#202630");
  gradient.addColorStop(0.5, "#111114");
  gradient.addColorStop(1, "#09090B");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1000, 1320);
  ctx.fillStyle = "#FF4D00";
  ctx.textAlign = "center";
  ctx.font = "bold 44px Arial";
  const nameWidth = ctx.measureText("MaskPay").width;
  ctx.save();
  ctx.translate(500 - (nameWidth + 72) / 2, 56);
  ctx.scale(1.25, 1.25);
  ctx.fill(new Path2D(mark.path), "evenodd");
  ctx.restore();
  ctx.fillStyle = "#f4f4f5";
  ctx.fillText("MaskPay", 536, 90);
  ctx.font = "bold 56px Arial";
  ctx.fillText(alias, 500, 177, 880);
  ctx.font = "32px monospace";
  ctx.fillText(expires && id ? id : "Direct UPI", 500, 232, 870);
  const code = await QRCode.toCanvas(value, {
    width: 760,
    margin: 4,
    errorCorrectionLevel: "M",
  });
  ctx.drawImage(code, 120, 266);
  ctx.font = "bold 52px Arial";
  ctx.fillText(rupees(amount), 500, 1115);
  ctx.font = "34px Arial";
  ctx.fillText(
    expires ? "Scan with your phone camera" : "Scan with your UPI app",
    500,
    1191,
  );
  ctx.font = "28px Arial";
  ctx.fillText(
    expires
      ? "Expires " +
          new Date(expires).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          }) +
          " IST"
      : "Direct UPI QR  ·  No expiry",
    500,
    1250,
  );
  ctx.fillStyle = "#9da6ae";
  ctx.font = "22px Arial";
  ctx.fillText("MaskPay  /  @codenameharsh07", 500, 1295);
  const link = document.createElement("a");
  link.download = "MaskPay-" + Date.now() + ".png";
  link.href = canvas.toDataURL();
  link.click();
}
