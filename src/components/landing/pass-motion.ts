const clamp = (v: number) => Math.max(0, Math.min(1, v));
function ease(value: number, start: number, end: number) {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

// Positions 0, 1, 2 and 3 correspond to the four chapter stops.
export function pose(
  stage: HTMLElement,
  position: number,
  still: boolean,
  approach: number,
) {
  const seal = ease(position, 0.05, 0.94);
  const revoke = ease(position, 1.09, 1.92);
  const renew = ease(position, 2.05, 2.94);
  const entry = ease(approach, 0, 1);
  const split = Math.sin(Math.PI * seal);
  const burn = Math.sin(Math.PI * revoke);
  const forge = Math.sin(Math.PI * renew);
  const yaw =
    23 -
    seal * 42 +
    revoke * 29 -
    renew * 25 +
    split * 38 -
    burn * 37 +
    forge * 36 +
    360 * ease(renew, 0, 0.68) -
    entry * 154;
  const pitch =
    -8 + seal * 18 - revoke * 13 + renew * 8 + burn * 19 - forge * 25;
  const roll =
    -7 +
    seal * 14 -
    revoke * 12 +
    renew * 10 +
    entry * 76 -
    burn * 18 +
    split * 9;
  const launch =
    1 -
    ease(seal, 0.49, 0.91) +
    ease(revoke, 0.05, 0.5) -
    ease(renew, 0.43, 0.88);
  const strike = Math.sin(Math.PI * ease(launch, 0, 0.21));
  const values = {
    yaw: (still ? 0 : yaw) + "deg",
    pitch: (still ? 0 : pitch) + "deg",
    roll: (still ? 0 : roll) + "deg",
    depth: (still ? 0 : split * 49 + forge * 17) + "cqw",
    zoom: still
      ? 1
      : 1 - split * 0.06 + burn * 0.1 - forge * 0.15 + strike * 0.09,
    launch: still ? 0 : launch,
    strike: still ? 0 : strike,
    entry,
    revoked: ease(revoke, 0.48, 0.94) - ease(renew, 0.04, 0.44),
    secure: 1 - ease(launch, 0.5, 1),
    light: split + burn + forge,
    scan: (seal - revoke + renew) * 100 + "%",
    sweep: position * 120 + "deg",
    progress: position / 3,
  };
  for (const [key, value] of Object.entries(values)) {
    stage.style.setProperty("--" + key, String(value));
  }
}

// A fixed path per module lets the same scroll position reproduce the same
// frame in either direction. The outer canvas leaves room for flying pieces.
export function qrRenderer(canvas: HTMLCanvasElement, patterns: string[]) {
  const ctx = canvas.getContext("2d");
  const codes = patterns.map((bits) => {
    const side = Math.sqrt(bits.length);
    return Array.from(bits, (bit, i) => {
      const x = i % side;
      const y = Math.floor(i / side);
      const angle = i * 2.39996;
      return {
        on: bit === "1",
        x: (x + 0.5) / side - 0.5,
        y: (y + 0.5) / side - 0.5,
        cell: 1 / side,
        delay: (0.32 * (x + side - y)) / (2 * side) + (i % 11) * 0.009,
        dx: Math.cos(angle) * (0.37 + (i % 7) / 10),
        dy: Math.sin(angle) * 0.65 - 0.66,
        dz: Math.sin(i * 347) * 0.6,
      };
    }).filter((item) => item.on);
  });
  let previous = "";
  return (position: number) => {
    if (!ctx) return;
    const code = position < 0.51 ? 0 : position < 2 ? 1 : 2;
    const amount =
      position < 1
        ? 0
        : position < 2
          ? ease(position, 1.08, 1.92)
          : 1 - ease(position, 2.06, 2.92);
    const key = code + "/" + amount.toFixed(4);
    if (key === previous) return;
    previous = key;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const unit = canvas.width / 3;
    for (const cell of codes[code]) {
      const t = clamp((amount - cell.delay) / 0.59);
      if (t >= 1) continue;
      const scale = unit / (1 - cell.dz * t);
      const w = scale * cell.cell * (1 - t * t);
      const cx = canvas.width / 2 + scale * (cell.x + cell.dx * t);
      const cy = canvas.height / 2 + scale * (cell.y + cell.dy * t);
      ctx.fillStyle =
        t === 0
          ? "#fff9f0"
          : t < 0.15
            ? "#ffd394"
            : t < 0.42
              ? "#ff8a33"
              : "#ff540b";
      ctx.globalAlpha = 1 - t * t;
      ctx.fillRect(cx - w / 2, cy - w / 2, w, w);
    }
  };
}
