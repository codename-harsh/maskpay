import { exposure, parseUpi, rupees } from "./upi-parser";
import mark from "./mark.json";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
// A phone or Wi-Fi link can drop a connection without telling the browser, which
// then sends every retry down the same dead one. Browsers keep requests with and
// without credentials on separate connections, so switching mode after a stall
// gets a new one. No request here needs cookies.
let route: RequestCredentials = "same-origin";
export const currentRoute = () => route;
/** Pass the route that stalled, so two stalls at once do not switch it back. */
export function leaveRoute(stalled: RequestCredentials) {
  if (route === stalled) route = stalled === "omit" ? "same-origin" : "omit";
}

export async function request<T>(
  url: string,
  body?: unknown,
  patience = 15000,
): Promise<T> {
  const credentials = currentRoute();
  let response: Response, data;
  try {
    response = await fetch(
      url,
      body === undefined
        ? { cache: "no-store" }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            credentials,
            signal: AbortSignal.timeout(patience),
          },
    );
    data = await response.json().catch((reason) => {
      // A cut-off success must not pass for an empty answer.
      if (response.ok) throw reason;
      return {};
    });
  } catch (reason) {
    const error = Error(
      "Couldn’t reach MaskPay. Check your connection and try again.",
    );
    // Callers tell a timeout from other failures by name.
    if (reason instanceof Error) error.name = reason.name;
    if (error.name === "TimeoutError") leaveRoute(credentials);
    throw error;
  }
  if (!response.ok)
    throw new ApiError(data.error || "Please try again.", response.status);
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
    return { payment, exposed: exposure(result.data) };
  } finally {
    image.close();
  }
}

export async function poster(
  value: string,
  alias: string,
  amount: string,
  expires?: number,
  note?: string,
) {
  const QRCode = await import("qrcode");
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 1320;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Image download unavailable.");
  await document.fonts.load('800 60px "Anek Latin Variable"').catch(() => {});
  const font = (size: number, weight = 600) =>
    `${weight} ${size}px "Anek Latin Variable", "Anek Devanagari Variable", Arial`;
  // Ivory paper prints cleanly and keeps the code easy to scan.
  ctx.fillStyle = "#efe6d5";
  ctx.fillRect(0, 0, 1000, 1320);
  ctx.fillStyle = "#14120f";
  ctx.fillRect(0, 1100, 1000, 220);
  ctx.textAlign = "center";
  ctx.font = font(78, 800);
  ctx.fillText(alias, 500, 128, 880);
  ctx.font = font(34);
  ctx.fillText(
    note || (expires ? "UPI payment request" : "Direct UPI"),
    500,
    184,
    880,
  );
  const code = await QRCode.toCanvas(value, {
    width: 800,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#14120f", light: "#ffffff" },
  });
  ctx.drawImage(code, 100, 226);
  ctx.font = font(44, 700);
  ctx.fillText(
    expires ? "Scan with your phone camera" : "Scan with your UPI app",
    500,
    1078,
  );
  ctx.fillStyle = "#efe6d5";
  ctx.textAlign = "left";
  ctx.font = font(70, 800);
  ctx.fillText(rupees(amount), 60, 1204, 480);
  ctx.font = font(28);
  ctx.fillText(
    expires
      ? "Works until " +
          new Date(expires).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            dateStyle: "medium",
            timeStyle: "short",
          }) +
          " IST"
      : "No expiry",
    60,
    1262,
    560,
  );
  ctx.fillStyle = "#2b55f5";
  ctx.save();
  ctx.translate(690, 1176);
  ctx.scale(1.25, 1.25);
  ctx.fill(new Path2D(mark.path), "evenodd");
  ctx.restore();
  ctx.fillStyle = "#efe6d5";
  ctx.font = font(46, 750);
  ctx.fillText("MaskPay", 762, 1211);
  const link = document.createElement("a");
  link.download = "MaskPay-" + Date.now() + ".png";
  link.href = canvas.toDataURL();
  link.click();
}
