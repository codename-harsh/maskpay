import {
  ACESFilmicToneMapping,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  InstancedMesh,
  Material,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  SpotLight,
  Vector2,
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
const palette = ["#1c1815", "#efe6d5", "#1d43f2", "#2b2520"].map(
  (c) => new Color(c),
);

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
/**
 * How tiles travel while they change. All of it is a pure function of scroll,
 * so going back up plays it in reverse.
 */
type Move = "flip" | "burst" | "fall" | "rise";
// Each frame says which tiles face out from scroll position `at` onwards.
type Frame = {
  at: number;
  span: number;
  cells: Uint8Array;
  order: Order;
  move?: Move;
};
const diagonal: Order = (x, y) => (x + y) / 2;
const upward: Order = (_, y) => 1 - y;
const outward: Order = (x, y) => Math.hypot(x - 0.5, y - 0.5) * 1.4;
const scatter: Order = (_x, _y, i) => noise(i);
const across: Order = (x) => x;
// The wall behind reacts from the board outwards.
const around: Order = (x, y) => Math.hypot((x - 0.5) * 1.5, y - 0.75);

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
  /** Lens angle. The distance follows it, so the framing stays the same. */
  fov: number;
  /** Where the main light stands. Shadows travel as it moves between stops. */
  sun: number;
};
const stops: Stop[] = [
  {
    from: [-3.0, 0.75, 8.1],
    to: [0, -0.1, 0],
    tall: 1.96,
    rise: 0,
    shift: 0.215,
    veil: 1,
    fov: 31,
    sun: -5.5,
  },
  {
    from: [-1.7, -1.2, 4.7],
    to: [0.1, -2.62, 0],
    tall: 2.95,
    rise: 1.3,
    shift: 0,
    veil: 0,
    fov: 54,
    sun: 3.2,
  },
  {
    from: [3.0, 0.2, 7.2],
    to: [0, -0.3, 0],
    tall: 2.0,
    rise: 0,
    shift: 0.215,
    veil: 1,
    fov: 38,
    sun: -5.8,
  },
  {
    from: [1.5, -1.5, 4.5],
    to: [0, -2.45, 0],
    tall: 2.95,
    rise: 1.3,
    shift: 0,
    veil: 0,
    fov: 56,
    sun: 4.2,
  },
  {
    from: [-2.5, 0.1, 8.4],
    to: [0, -0.72, 0],
    tall: 1.9,
    rise: 0,
    shift: 0.215,
    veil: 1,
    fov: 44,
    sun: -4.5,
  },
  {
    from: [0, 0.2, 9.5],
    to: [0, 0.2, 0],
    tall: 1.66,
    rise: 0,
    shift: 0.22,
    veil: 1,
    fov: 25,
    sun: -4,
  },
];
export const lastStop = stops.length - 1;

const FLOOR = -2.52;
// Stops were framed with a 34 degree lens.
const LENS = Math.tan((34 * Math.PI) / 360);
const KEY = 3.3,
  AMBIENT = 0.14;
type Touch = { x: number; y: number; power: number };
type Options = {
  frames: Frame[];
  size: number;
  top: number;
  seed: number;
  z?: number;
};

/** What never changes about a tile: its place on the board and its quirks. */
type Seat = {
  x: number;
  y: number;
  diagonal: number;
  open: number;
  n1: number;
  n2: number;
  n3: number;
};
const local = (progress: number, order: number) =>
  smooth((progress - order * 0.6) / 0.4);

class Tiles {
  mesh: InstancedMesh;
  private state: Float32Array;
  private faces: Float32Array;
  private seats: Seat[];
  /** Turning order of every tile, worked out once per frame of the story. */
  private orders: Float32Array[];
  private rest = -1;
  constructor(
    readonly columns: number,
    readonly rows: number,
    private options: Options,
  ) {
    const count = columns * rows;
    const { size, z: depth = 0 } = options;
    this.mesh = new InstancedMesh(
      new RoundedBoxGeometry(
        size * 0.97,
        size * 0.97,
        size * 0.5,
        1,
        size * 0.1,
      ),
      depth < 0
        ? new MeshLambertMaterial()
        : new MeshStandardMaterial({ roughness: 0.42, metalness: 0 }),
      count,
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.state = new Float32Array(count).fill(NaN);
    this.faces = new Float32Array(count).fill(-1);
    this.seats = Array.from({ length: count }, (_, i) => {
      const cx = i % columns,
        cy = Math.floor(i / columns);
      const x = cx / (columns - 1),
        y = cy / (rows - 1);
      return {
        x: (cx - (columns - 1) / 2) * size,
        y: options.top - (cy + 0.5) * size,
        diagonal: (x + y) / 2,
        open: clamp(outward(x, y, i)),
        n1: noise(i + options.seed),
        n2: noise(i + options.seed + 9),
        n3: noise(i + options.seed + 71),
      };
    });
    this.orders = options.frames.map((frame) =>
      Float32Array.from({ length: count }, (_, i) =>
        clamp(
          frame.order(
            (i % columns) / (columns - 1),
            Math.floor(i / columns) / (rows - 1),
            i,
          ),
        ),
      ),
    );
  }
  /**
   * `open` runs 0 to 1 once, when the page opens. `glint` is a ridge that
   * crosses the board now and then, and `touch` is the pointer on the board.
   */
  update(p: number, open: number, glint: number, touch: Touch) {
    const { state, faces, seats } = this;
    const { frames, size, z: depth = 0 } = this.options;
    let index = frames.length - 1;
    while (index > 0 && frames[index].at > p) index--;
    const frame = frames[index];
    const before = frames[Math.max(0, index - 1)].cells;
    const move = frame.move ?? "flip";
    const orders = this.orders[index];
    const sweep = glint > -0.25 && glint < 1.25;
    const still =
      p >= frame.at + frame.span && open >= 1 && !sweep && touch.power < 0.004;
    // Nothing moves until the scroll, the glint or the pointer says so.
    if (still && this.rest === index) return false;
    this.rest = still ? index : -1;
    let changed = false,
      recoloured = false;
    for (let i = 0; i < state.length; i++) {
      const seat = seats[i];
      const { x: homeX, y: homeY, n1, n2, n3 } = seat;
      const order = orders[i];
      let turn = 1;
      if (index > 0 && (move !== "flip" || before[i] !== frame.cells[i]))
        turn = local((p - frame.at) / frame.span, order);
      const start = open < 1 ? local(open, seat.open) : 1;
      const away = move === "fall" ? turn : move === "rise" ? 1 - turn : 0;
      const ridge = sweep ? Math.exp(-((seat.diagonal - glint) ** 2) * 90) : 0;
      const reach =
        touch.power > 0.004
          ? touch.power *
            Math.exp(-((homeX - touch.x) ** 2 + (homeY - touch.y) ** 2) / 0.16)
          : 0;
      const live = away > 0.01 ? 0 : ridge * 0.6 + reach;
      const next = live > 0.004 ? NaN : turn + start * 4 + index * 16;
      if (state[i] === next) continue;
      state[i] = next;
      changed = true;

      const { position, rotation } = scratch;
      position.set(homeX, homeY, depth + 0.02 + (n1 - 0.5) * size * 0.09);
      rotation.set((n1 - 0.5) * 0.035, (n2 - 0.5) * 0.035, 0);

      if (move === "flip") {
        position.z += Math.sin(Math.PI * turn) * size * 2.4;
        rotation.x += (turn - 1) * Math.PI;
      } else if (move === "burst") {
        fling(Math.sin(Math.PI * turn), n1, n2, n3);
        rotation.x += (turn - 1) * Math.PI * 3;
        rotation.y += turn * Math.PI * 2;
      } else {
        // A loose pile on the counter, in front of the board.
        const heapX = homeX * 1.2 + (n1 - 0.5) * 1.5;
        const heapZ = 0.75 + n2 * n2 * 2.1;
        const heapY = FLOOR + size * 0.3 + n3 * n3 * 0.16;
        const drop = move === "fall" ? away * away : away;
        position.x += (heapX - homeX) * away;
        position.y += (heapY - homeY) * drop;
        position.z += (heapZ - depth) * Math.sqrt(away);
        rotation.x -= away * Math.PI * (0.5 + 2 * Math.round(1 + n3));
        rotation.z += away * n2 * Math.PI * 2;
        if (move === "rise") {
          const arc = Math.sin(Math.PI * turn);
          const swirl = order * 7 + turn * 5;
          position.x += Math.cos(swirl) * 1.5 * arc;
          position.z += (Math.sin(swirl) + 1) * 0.9 * arc;
        }
      }
      if (start < 1) {
        fling(Math.sin(Math.PI * start), n1, n2, n3);
        rotation.x += start * Math.PI * 2;
        rotation.z += Math.sin(Math.PI * start) * (n2 - 0.5) * 3;
      }
      if (live) {
        position.z += (ridge * 0.5 + reach * 2.6) * size;
        rotation.x +=
          ridge * 0.32 -
          reach *
            clamp(Math.abs(homeY - touch.y) * 3) *
            Math.sign(homeY - touch.y) *
            0.7;
        rotation.y +=
          reach *
          clamp(Math.abs(homeX - touch.x) * 3) *
          Math.sign(homeX - touch.x) *
          0.7;
      }
      scratch.updateMatrix();
      this.mesh.setMatrixAt(i, scratch.matrix);
      // The colour swaps while the tile is edge-on, like a two-sided tile.
      const swap = move === "fall" ? 0.2 : 0.5;
      const face =
        start > 0.2 && start < 0.8 && n3 > 0.6
          ? 2
          : turn < swap
            ? before[i]
            : frame.cells[i];
      if (faces[i] !== face) {
        faces[i] = face;
        recoloured = true;
        tint.copy(palette[face]).multiplyScalar(0.93 + n1 * 0.09);
        this.mesh.setColorAt(i, tint);
      }
    }
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
    if (recoloured) this.mesh.instanceColor!.needsUpdate = true;
    return changed;
  }
}
/** Throws a tile out towards the camera and back. */
function fling(amount: number, n1: number, n2: number, n3: number) {
  const { position } = scratch;
  const angle = n1 * Math.PI * 2;
  position.x += (position.x * 0.8 + Math.cos(angle) * 1.5) * amount;
  position.y += (position.y * 0.45 + Math.sin(angle) * 1.1 + 0.3) * amount;
  position.z += (0.6 + n2 * n3 * 4.2) * amount;
}
const nowhere: Touch = { x: 9, y: 9, power: 0 };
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
  live: boolean,
) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  // Without a GPU the processor draws the scene and the page freezes for
  // seconds. The flag above misses some of these, so check the name too.
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const device = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  if (/swiftshader|llvmpipe|softpipe|basic render/i.test(String(device))) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw Error("No GPU");
  }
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
  scene.environmentIntensity = AMBIENT;
  room.dispose();
  pmrem.dispose();

  const qrTop = 2.16;
  const stripTop = qrTop - SIDE * UNIT - 0.1;
  // Tiles are two-sided, so some land with the light face up.
  const pile = qrCells(null).map((_, i) => (noise(i + 300) > 0.66 ? 1 : 0));
  const code = new Tiles(SIDE, SIDE, {
    size: UNIT,
    top: qrTop,
    seed: 0,
    frames: [
      { at: -1, span: 1, cells: qrCells(codes.masked), order: diagonal },
      {
        at: 0.2,
        span: 0.66,
        cells: qrCells(codes.direct),
        order: scatter,
        move: "burst",
      },
      { at: 1.24, span: 0.6, cells: qrCells(codes.masked), order: upward },
      {
        at: 3.2,
        span: 0.72,
        cells: pile,
        order: (x, y, i) => (1 - y) * 0.55 + noise(i) * 0.45,
        move: "fall",
      },
      {
        at: 4.14,
        span: 0.74,
        cells: qrCells(codes.yours),
        order: outward,
        move: "rise",
      },
    ],
  });
  const label = new Tiles(COLUMNS, ROWS, {
    size: UNIT / 2,
    top: stripTop,
    seed: 5000,
    frames: [
      { at: -1, span: 1, cells: strip("########@UPI"), order: across },
      { at: 0.35, span: 0.4, cells: strip("ASHA.RAO@UPI"), order: across },
      { at: 1.4, span: 0.45, cells: strip("########@UPI"), order: across },
      { at: 2.35, span: 0.25, cells: strip("USED 0 OF 5"), order: across },
      ...[1, 2, 3, 4, 5].map((n) => ({
        at: 2.66 + n * 0.075,
        span: 0.065,
        cells: strip(`USED ${n} OF 5`),
        order: upward,
      })),
      { at: 3.35, span: 0.45, cells: strip("SWITCHED OFF"), order: across },
      { at: 4.4, span: 0.4, cells: strip("MAKE YOURS"), order: across },
    ],
  });
  // Large tiles on the shop wall. They turn blue whenever the ID is covered.
  const plain = new Uint8Array(42 * 15).fill(3);
  const glazed = new Uint8Array(42 * 15).fill(2);
  const wall = new Tiles(42, 15, {
    size: 0.66,
    top: FLOOR + 15 * 0.66,
    seed: 9000,
    z: -2.3,
    frames: [
      { at: -1, span: 1, cells: plain, order: around },
      { at: 1.4, span: 0.52, cells: glazed, order: around },
      { at: 2.12, span: 0.6, cells: plain, order: across },
      { at: 4.36, span: 0.55, cells: glazed, order: around },
    ],
  });
  wall.mesh.castShadow = false;

  for (const tiles of [code, label, wall]) tiles.update(0, 1, -9, nowhere);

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
  const counterTop = new MeshStandardMaterial({
    color: "#171411",
    roughness: 0.42,
    metalness: 0.2,
  });
  const counter = new Mesh(new PlaneGeometry(60, 40), counterTop);
  counter.rotation.x = -Math.PI / 2;
  counter.position.y = FLOOR;
  for (const item of [back, foot]) item.castShadow = item.receiveShadow = true;
  counter.receiveShadow = true;
  scene.add(code.mesh, label.mesh, wall.mesh, back, foot, counter);

  // A polished counter: the scene again, upside down, under a clear surface.
  // Only for larger screens, because it draws every tile a second time.
  const small = Math.min(innerWidth, innerHeight) < 600;
  const mirror = new Group();
  const polish = (on: boolean) => {
    mirror.visible = on;
    counterTop.opacity = on ? 0.9 : 1;
    counterTop.transparent = on;
    counterTop.needsUpdate = true;
  };
  if (!small) {
    for (const { mesh } of [code, label, wall]) {
      const twin = new InstancedMesh(mesh.geometry, mesh.material, mesh.count);
      twin.instanceMatrix = mesh.instanceMatrix;
      twin.instanceColor = mesh.instanceColor;
      twin.frustumCulled = false;
      mirror.add(twin);
    }
    for (const item of [back, foot]) {
      const twin = new Mesh(item.geometry, item.material);
      twin.position.copy(item.position);
      mirror.add(twin);
    }
    mirror.scale.y = -1;
    mirror.position.y = 2 * FLOOR;
    scene.add(mirror);
  }
  polish(!small);

  // Dust in the light, cut from the same squares as everything else.
  const specks = new Float32Array(small ? 240 : 660);
  for (let i = 0; i < specks.length; i += 3) {
    specks[i] = (noise(i) - 0.5) * 11;
    specks[i + 1] = noise(i + 1) * 6 + FLOOR;
    specks[i + 2] = noise(i + 2) * 6 - 1.4;
  }
  const dust = new Points(
    new BufferGeometry().setAttribute(
      "position",
      new BufferAttribute(specks, 3),
    ),
    new PointsMaterial({
      color: "#ffe2bd",
      size: 0.022,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  dust.visible = live;
  scene.add(dust);

  const key = new DirectionalLight("#fff1dc", KEY);
  key.position.set(-5.5, 5.2, 5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 1536);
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
  const touch: Touch = { x: 9, y: 9, power: 0 };
  const ray = new Raycaster();
  const face = new Plane(new Vector3(0, 0, 1), 0);
  const spot = new Vector3(),
    screen = new Vector2();
  let position = 0,
    pulse = 1,
    pulseStart = 0;
  let width = 1,
    height = 1,
    ratio = 1;
  let frame = 0,
    visible = true,
    pointed = false,
    stale = true,
    beat = 0,
    skip = false,
    dead = false;
  let slow = 0,
    previous = 0,
    tier = 0;

  /**
   * Switching off is also a light cue. The main light stutters and dies, one
   * lamp stays on the fallen tiles, and the last board brings the light back.
   */
  function light(t: number, s: Stop, e: Stop) {
    const off =
      smooth((position - 3.2) / 0.42) * (1 - smooth((position - 4.3) / 0.45));
    const failing = position > 3.2 && position < 3.62;
    const stutter =
      failing && noise(Math.floor(position * 46)) > 0.55 ? 0.3 : 1;
    const power = (1 - 0.9 * off) * stutter;
    key.intensity = KEY * power;
    scene.environmentIntensity = AMBIENT * (0.35 + 0.65 * power);
    const sun = s.sun + (e.sun - s.sun) * t;
    if (Math.abs(key.position.x - sun) > 0.02) {
      key.position.x = sun;
      stale = true;
    }
    // The rim lamp swings over to become the one above the pile.
    rim.position.set(5.5 - 4.6 * off, 3.6 + 0.6 * off, -4.5 + 7.6 * off);
    rim.target.position.set(0, -2.4 * off, 1.3 * off);
    rim.intensity = 90 + 70 * off;
  }
  function place() {
    const i = Math.min(lastStop - 1, Math.floor(position));
    const t = smooth(position - i);
    const s = stops[i],
      e = stops[i + 1];
    const portrait = clamp((1.15 - width / height) / 0.6);
    // Older 4:3 screens have less width beside the text, so step back a little.
    const squeeze = clamp((1.6 - width / height) / 0.4) * (1 - portrait) * 0.17;
    const mix = (u: number, v: number) => u + (v - u) * t;
    light(t, s, e);
    const fov = mix(s.fov, e.fov);
    // Pulls back from the tiles while they gather, when the page opens.
    const near = (1 - pulse) ** 3;
    to.fromArray(s.to).lerp(a.fromArray(e.to), t);
    from.fromArray(s.from).lerp(a.fromArray(e.from), t);
    to.y += mix(s.rise, e.rise) * portrait;
    from.y += mix(s.rise, e.rise) * portrait;
    veil(mix(s.veil, e.veil));
    from
      .sub(to)
      .multiplyScalar(
        (1 + (mix(s.tall, e.tall) - 1) * portrait + squeeze) *
          (1 + 0.14 * Math.sin(Math.PI * t)) *
          (1 - 0.55 * near) *
          (LENS / Math.tan((fov * Math.PI) / 360)),
      );
    // Tall screens look more squarely at the board, so nothing is cut off.
    from.x *= 1 - 0.45 * portrait;
    from.add(to);
    from.x += pointer.x * 0.45;
    from.y = Math.max(-2.2, from.y - pointer.y * 0.16);
    // Fog hides the counter's far edge, never the board, at any distance.
    const distance = from.distanceTo(to);
    fog.near = distance + 1.2;
    fog.far = distance + 14;
    camera.position.copy(from);
    camera.lookAt(to);
    // A slight bank through each move, level again at every stop.
    camera.rotateZ(
      Math.sin(Math.PI * t) * (i % 2 ? 0.075 : -0.075) + near * 0.2,
    );
    camera.fov = fov;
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
    // The slowest devices draw the scene on every other frame, which leaves
    // time for the scroll and the text to stay smooth.
    if (tier === 2 && (skip = !skip)) return request();
    if (pulse < 1) pulse = Math.min(1, (now - pulseStart) / 2300);
    pointer.x += (pointer.tx - pointer.x) * 0.07;
    pointer.y += (pointer.ty - pointer.y) * 0.07;
    const moving =
      Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) >
      0.002;
    if (live) {
      ray.setFromCamera(screen, camera);
      const hit = pointed && ray.ray.intersectPlane(face, spot);
      const inside = hit && Math.abs(spot.x) < 2 && Math.abs(spot.y) < 2.3;
      touch.power += ((inside ? 1 : 0) - touch.power) * 0.1;
      if (inside) {
        const ease = touch.power < 0.05 ? 1 : 0.16;
        touch.x += (spot.x - touch.x) * ease;
        touch.y += (spot.y - touch.y) * ease;
      }
    }
    const glint = live && tier < 2 ? ((now / 5200) % 1) * 2.6 - 0.4 : -9;
    const moved = [
      code.update(position, pulse, glint, touch),
      label.update(position, pulse, glint, touch),
      wall.update(position, 1, -9, nowhere),
    ];
    if (dust.visible) {
      dust.position.y = Math.sin(now / 7000) * 0.35;
      dust.rotation.y = Math.sin(now / 11000) * 0.12 + position * 0.05;
    }
    place();
    // Shadows redraw every tile again, so moving ones refresh on every other
    // frame, or less often on slow devices.
    stale ||= moved[0] || moved[1];
    beat = (beat + 1) % (2 + tier);
    if (stale && !beat) {
      renderer.shadowMap.needsUpdate = true;
      stale = false;
    }
    renderer.render(scene, camera);
    // Three sustained slow stretches lower quality one step at a time.
    const gap = now - previous;
    previous = now;
    if (gap < 120) slow = gap > 26 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && tier < 2) {
      slow = 0;
      tier++;
      if (mirror.visible) polish(false);
      if (tier === 2) {
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.map?.dispose();
        key.shadow.map = null;
        renderer.shadowMap.needsUpdate = true;
      }
      resize();
    }
    if (live || pulse < 1 || moving) request();
  }
  function request() {
    if (!frame && !dead) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const box = canvas.parentElement!.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    ratio = Math.min(devicePixelRatio, [1.5, 1.15, 1][tier]);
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
      pointed = true;
      screen.set(x, -y);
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
        if (item instanceof Mesh || item instanceof Points) {
          item.geometry.dispose();
          (item.material as Material).dispose();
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
