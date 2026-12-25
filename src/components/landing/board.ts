import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SpotLight,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { blocks } from "@/lib/pixels";
import type { Codes } from "./codes";

const QR = 33,
  QUIET = 2,
  SIDE = QR + 2 * QUIET;
const COLUMNS = 73,
  ROWS = 11;
const UNIT = 0.1;
const palette = ["#1c1815", "#efe6d5", "#ff2f73"].map((c) => new Color(c));

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const noise = (n: number) => {
  const v = Math.sin(n * 89.237 + 42.11) * 43758.5453;
  return v - Math.floor(v);
};

type Order = (x: number, y: number, i: number) => number;
// Each frame says which tiles face out from scroll position `at` onwards.
type Frame = { at: number; span: number; cells: Uint8Array; order: Order };
const diagonal: Order = (x, y) => (x + y) / 2;
const upward: Order = (_, y) => 1 - y;
const outward: Order = (x, y) => Math.hypot(x - 0.5, y - 0.5) * 1.4;
const scatter: Order = (_x, _y, i) => noise(i);
const across: Order = (x) => x;

/**
 * Camera and target for each stop. On tall screens `tall` moves the camera back
 * and `rise` lifts the target. `shift` slides the board aside for the text and
 * `veil` is how much the text side is darkened.
 */
type Stop = {
  from: number[];
  to: number[];
  tall: number;
  rise: number;
  shift: number;
  veil: number;
};
const stops: Stop[] = [
  {
    from: [-3.0, 0.75, 8.1],
    to: [0, -0.1, 0],
    tall: 1.96,
    rise: 0,
    shift: 0.215,
    veil: 1,
  },
  {
    from: [-1.7, -1.2, 4.7],
    to: [0.1, -2.62, 0],
    tall: 2.95,
    rise: 1.3,
    shift: 0,
    veil: 0,
  },
  {
    from: [3.0, 0.2, 7.2],
    to: [0, -0.3, 0],
    tall: 2.0,
    rise: 0,
    shift: 0.215,
    veil: 1,
  },
  {
    from: [1.5, -1.5, 4.5],
    to: [0, -2.45, 0],
    tall: 2.95,
    rise: 1.3,
    shift: 0,
    veil: 0,
  },
  {
    from: [-2.7, -1.6, 7.9],
    to: [0, -0.1, 0],
    tall: 1.9,
    rise: 0,
    shift: 0.215,
    veil: 1,
  },
  {
    from: [0, 0.2, 9.5],
    to: [0, 0.2, 0],
    tall: 1.66,
    rise: 0,
    shift: 0.22,
    veil: 1,
  },
];
export const lastStop = stops.length - 1;

class Tiles {
  mesh: InstancedMesh;
  private angle = new Float32Array(0);
  constructor(
    readonly columns: number,
    readonly rows: number,
    private size: number,
    private top: number,
    private frames: Frame[],
    private seed: number,
    bevel: number,
  ) {
    const count = columns * rows;
    this.mesh = new InstancedMesh(
      new RoundedBoxGeometry(
        size * 0.97,
        size * 0.97,
        size * 0.5,
        bevel,
        size * 0.1,
      ),
      new MeshStandardMaterial({ roughness: 0.42, metalness: 0 }),
      count,
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.angle = new Float32Array(count).fill(NaN);
  }
  /** `pulse` runs 0 to 1 once, when the page opens. */
  update(p: number, pulse: number) {
    let index = this.frames.length - 1;
    while (index > 0 && this.frames[index].at > p) index--;
    const frame = this.frames[index];
    const before = this.frames[Math.max(0, index - 1)].cells;
    const { columns, rows, size, angle } = this;
    let changed = false;
    for (let i = 0; i < angle.length; i++) {
      const cx = i % columns,
        cy = Math.floor(i / columns);
      const x = cx / (columns - 1),
        y = cy / (rows - 1);
      const local = (progress: number, order: number) =>
        smooth((progress - order * 0.62) / 0.38);
      let turn = 1;
      if (index > 0 && before[i] !== frame.cells[i])
        turn = local((p - frame.at) / frame.span, clamp(frame.order(x, y, i)));
      const wave = pulse < 1 ? local(pulse, clamp(diagonal(x, y, i))) : 0;
      const state = turn + wave * 4 + index * 16;
      if (angle[i] === state) continue;
      angle[i] = state;
      changed = true;
      const lift = Math.sin(Math.PI * turn) + Math.sin(Math.PI * wave);
      const jitter = noise(i + this.seed);
      scratch.position.set(
        (cx - (columns - 1) / 2) * size,
        this.top - (cy + 0.5) * size,
        0.02 + lift * size * 1.5 + (jitter - 0.5) * size * 0.09,
      );
      scratch.rotation.set(
        (turn - 1) * Math.PI + wave * Math.PI * 2 + (jitter - 0.5) * 0.035,
        (noise(i + this.seed + 9) - 0.5) * 0.035,
        0,
      );
      scratch.updateMatrix();
      this.mesh.setMatrixAt(i, scratch.matrix);
      // The colour swaps while the tile is edge-on, like a two-sided tile.
      const face =
        wave > 0.25 && wave < 0.75
          ? 2
          : turn < 0.5
            ? before[i]
            : frame.cells[i];
      tint.copy(palette[face]).multiplyScalar(0.93 + jitter * 0.09);
      this.mesh.setColorAt(i, tint);
    }
    if (changed) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
    return changed;
  }
}
const scratch = new Object3D();
const tint = new Color();

function qrCells(bits: string | null) {
  const cells = new Uint8Array(SIDE * SIDE).fill(bits ? 1 : 0);
  if (bits)
    for (let i = 0; i < bits.length; i++)
      cells[(Math.floor(i / QR) + QUIET) * SIDE + (i % QR) + QUIET] = Number(
        bits[i],
      );
  return cells;
}
const strip = (text: string) => blocks(text, COLUMNS, ROWS);

export function createBoard(
  canvas: HTMLCanvasElement,
  codes: Codes,
  lost: () => void,
  veil: (amount: number) => void,
) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const ground = new Color("#0c0b0a");
  scene.background = ground;
  const fog = new Fog(ground, 9, 22);
  scene.fog = fog;
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.14;
  room.dispose();
  pmrem.dispose();

  const qrTop = 2.16;
  const stripTop = qrTop - SIDE * UNIT - 0.1;
  const code = new Tiles(
    SIDE,
    SIDE,
    UNIT,
    qrTop,
    [
      { at: -1, span: 1, cells: qrCells(codes.masked), order: diagonal },
      { at: 0.3, span: 0.55, cells: qrCells(codes.direct), order: diagonal },
      { at: 1.28, span: 0.6, cells: qrCells(codes.masked), order: upward },
      { at: 3.25, span: 0.6, cells: qrCells(null), order: scatter },
      { at: 4.25, span: 0.6, cells: qrCells(codes.yours), order: outward },
    ],
    0,
    2,
  );
  const label = new Tiles(
    COLUMNS,
    ROWS,
    UNIT / 2,
    stripTop,
    [
      { at: -1, span: 1, cells: strip("########@UPI"), order: across },
      { at: 0.35, span: 0.4, cells: strip("ASHA.RAO@UPI"), order: across },
      { at: 1.4, span: 0.45, cells: strip("########@UPI"), order: across },
      { at: 2.3, span: 0.25, cells: strip("USED 0 OF 5"), order: across },
      ...[1, 2, 3, 4, 5].map((n) => ({
        at: 2.55 + n * 0.12,
        span: 0.09,
        cells: strip(`USED ${n} OF 5`),
        order: upward,
      })),
      { at: 3.35, span: 0.45, cells: strip("SWITCHED OFF"), order: across },
      { at: 4.4, span: 0.4, cells: strip("MAKE YOURS"), order: across },
    ],
    5000,
    1,
  );

  const metal = new MeshStandardMaterial({
    color: "#1d1a17",
    roughness: 0.36,
    metalness: 0.85,
  });
  const back = new Mesh(
    new RoundedBoxGeometry(3.94, 4.62, 0.22, 4, 0.07),
    metal,
  );
  back.position.set(0, qrTop - 2.19, -0.14);
  const foot = new Mesh(new RoundedBoxGeometry(4.3, 0.2, 1.5, 3, 0.06), metal);
  foot.position.set(0, -2.42, -0.1);
  const counter = new Mesh(
    new PlaneGeometry(60, 40),
    new MeshStandardMaterial({
      color: "#171411",
      roughness: 0.5,
      metalness: 0.2,
    }),
  );
  counter.rotation.x = -Math.PI / 2;
  counter.position.y = -2.52;
  for (const item of [back, foot]) item.castShadow = item.receiveShadow = true;
  counter.receiveShadow = true;
  scene.add(code.mesh, label.mesh, back, foot, counter);

  const key = new DirectionalLight("#fff1dc", 3.1);
  key.position.set(-5.5, 5.2, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -4,
    right: 4,
    top: 4,
    bottom: -4,
    near: 1,
    far: 18,
  });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 3;
  const rim = new SpotLight("#ffe6cc", 90, 22, 0.7, 0.8);
  rim.position.set(5.5, 3.6, -4.5);
  scene.add(key, rim, rim.target);

  const camera = new PerspectiveCamera(34, 1, 0.1, 60);
  const from = new Vector3(),
    to = new Vector3(),
    a = new Vector3();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let position = 0,
    pulse = 1,
    pulseStart = 0;
  let width = 1,
    height = 1,
    ratio = 1;
  let frame = 0,
    visible = true,
    dead = false;
  let slow = 0,
    previous = 0,
    tier = 0;

  function place() {
    const i = Math.min(lastStop - 1, Math.floor(position));
    const t = smooth(position - i);
    const s = stops[i],
      e = stops[i + 1];
    const portrait = clamp((1.15 - width / height) / 0.6);
    // Older 4:3 screens have less width beside the text, so step back a little.
    const squeeze = clamp((1.6 - width / height) / 0.4) * (1 - portrait) * 0.17;
    const mix = (u: number, v: number) => u + (v - u) * t;
    to.fromArray(s.to).lerp(a.fromArray(e.to), t);
    from.fromArray(s.from).lerp(a.fromArray(e.from), t);
    to.y += mix(s.rise, e.rise) * portrait;
    from.y += mix(s.rise, e.rise) * portrait;
    veil(mix(s.veil, e.veil));
    from
      .sub(to)
      .multiplyScalar(1 + (mix(s.tall, e.tall) - 1) * portrait + squeeze);
    // Tall screens look more squarely at the board, so nothing is cut off.
    from.x *= 1 - 0.45 * portrait;
    from.add(to);
    from.x += pointer.x * 0.28;
    from.y = Math.max(-2.2, from.y - pointer.y * 0.16);
    // Fog hides the counter's far edge, never the board, at any distance.
    const distance = from.distanceTo(to);
    fog.near = distance + 1.2;
    fog.far = distance + 14;
    camera.position.copy(from);
    camera.lookAt(to);
    const dx = mix(s.shift, e.shift) * (1 - portrait) * width;
    camera.setViewOffset(
      width,
      height,
      -dx,
      portrait * height * 0.215,
      width,
      height,
    );
  }
  function draw(now: number) {
    frame = 0;
    if (dead || !visible || document.hidden) return;
    if (pulse < 1) pulse = Math.min(1, (now - pulseStart) / 1300);
    pointer.x += (pointer.tx - pointer.x) * 0.07;
    pointer.y += (pointer.ty - pointer.y) * 0.07;
    const moving =
      Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) >
      0.002;
    const moved = [code.update(position, pulse), label.update(position, pulse)];
    if (moved.includes(true)) renderer.shadowMap.needsUpdate = true;
    place();
    renderer.render(scene, camera);
    // Three sustained slow stretches lower quality one step at a time.
    const gap = now - previous;
    previous = now;
    if (gap < 120) slow = gap > 26 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && tier < 2) {
      slow = 0;
      tier++;
      if (tier === 2) {
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.map?.dispose();
        key.shadow.map = null;
        renderer.shadowMap.needsUpdate = true;
      }
      resize();
    }
    if (pulse < 1 || moving) request();
  }
  function request() {
    if (!frame && !dead) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const box = canvas.parentElement!.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    ratio = Math.min(devicePixelRatio, [1.75, 1.25, 1][tier]);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    request();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement!);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
  });
  sight.observe(canvas);
  const onLost = (event: Event) => {
    event.preventDefault();
    dead = true;
    lost();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  document.addEventListener("visibilitychange", request);
  resize();

  return {
    seek(p: number) {
      position = Math.min(lastStop, Math.max(0, p));
      request();
    },
    open() {
      pulse = 0;
      pulseStart = performance.now();
      request();
    },
    tilt(x: number, y: number) {
      pointer.tx = x;
      pointer.ty = y;
      request();
    },
    info: () => ({ tier, ratio, ...renderer.info.render }),
    dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      sight.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      document.removeEventListener("visibilitychange", request);
      scene.traverse((item) => {
        if (item instanceof Mesh) {
          item.geometry.dispose();
          (item.material as MeshStandardMaterial).dispose();
          if (item instanceof InstancedMesh) item.dispose();
        }
      });
      environment.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}
export type Board = ReturnType<typeof createBoard>;
