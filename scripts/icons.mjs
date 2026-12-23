import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import mark from "../src/lib/mark.json" with { type: "json" };

// Pin the same silhouette to a square canvas at every display density.
function artwork({ rounded = true, maskable = false, monochrome = false } = {}) {
  const scale = maskable ? 0.77 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54" width="54" height="54">${monochrome ? "" : `
  <defs><linearGradient id="orange" x2="0" y2="1"><stop stop-color="#ff8036"/><stop offset=".63" stop-color="#ff5405"/><stop offset="1" stop-color="#ff4800"/></linearGradient></defs>
  <rect width="54" height="54" rx="${rounded ? 12 : 0}" fill="url(#orange)"/>`}
  <path transform="translate(27 27) scale(${scale}) translate(-22 -15)" fill="${monochrome ? "black" : "#09090b"}" fill-rule="evenodd" d="${mark.path}"/>
</svg>\n`;
}

function png(size, options) {
  return sharp(Buffer.from(artwork(options)), { density: 1440 })
    .resize(size, size)
    .png({ palette: true, dither: 0 })
    .toBuffer();
}

// ICO stores a directory followed by one PNG for each resolution.
async function favicon(sizes) {
  const images = await Promise.all(sizes.map((size) => png(size)));
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  images.forEach((image, index) => {
    const pos = 6 + index * 16;
    header[pos] = header[pos + 1] = sizes[index];
    header.writeUInt16LE(1, pos + 4);
    header.writeUInt16LE(32, pos + 6);
    header.writeUInt32LE(image.length, pos + 8);
    header.writeUInt32LE(offset, pos + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

await writeFile("src/app/icon.svg", artwork());
await writeFile("src/app/favicon.ico", await favicon([16, 32, 48]));
await writeFile("src/app/icon.png", await png(32));
await writeFile("src/app/apple-icon.png", await png(180, { rounded: false }));
await writeFile("public/mask-icon.svg", artwork({ monochrome: true }));
for (const size of [192, 512]) {
  await writeFile(`public/maskpay-${size}.png`, await png(size));
}
await writeFile(
  "public/maskpay-maskable.png",
  await png(512, { rounded: false, maskable: true }),
);
