"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending,
  Group,
  InstancedMesh,
  Object3D,
  Shape,
  Path,
  Color,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
} from "three";
import type { Shot } from "./Intro";

type Props = {
  pattern: string;
  shot: RefObject<Shot>;
  ready: () => void;
  fail: () => void;
};
const tau = Math.PI * 2;
function curve(time: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return u * u * (3 - 2 * u);
}
const noise = (n: number) => {
  const v = Math.sin(n * 89.237 + 42.11) * 43758.5453;
  return v - Math.floor(v);
};
function square(w: number, r: number) {
  const s = new Shape();
  const v = w / 2;
  s.moveTo(-v + r, -v);
  s.lineTo(v - r, -v);
  s.quadraticCurveTo(v, -v, v, -v + r);
  s.lineTo(v, v - r);
  s.quadraticCurveTo(v, v, v - r, v);
  s.lineTo(-v + r, v);
  s.quadraticCurveTo(-v, v, -v, v - r);
  s.lineTo(-v, -v + r);
  s.quadraticCurveTo(-v, -v, -v + r, -v);
  return s;
}
const extrusion = (depth: number, bevelSize: number) => ({
  depth,
  bevelSize,
  bevelThickness: bevelSize,
  bevelSegments: 2,
  curveSegments: 6,
});
const caseShape = square(3.37, 0.21);
const tile = square(0.86, 0.14);
const finder = square(6.8, 1.26);
finder.holes.push(square(5.14, 0.54));
const center = square(2.84, 0.47);
function emblem() {
  const path = new Shape();
  path.moveTo(-22, -14);
  path.lineTo(-18, 14);
  path.lineTo(-10, 14);
  path.lineTo(0, 4);
  path.lineTo(10, 14);
  path.lineTo(18, 14);
  path.lineTo(22, -14);
  path.lineTo(12, -14);
  path.lineTo(9, -7);
  path.lineTo(0, -14);
  path.lineTo(-9, -7);
  path.lineTo(-12, -14);
  path.closePath();
  for (const side of [1, -1]) {
    const eye = new Path();
    eye.moveTo(side * 13, 5);
    eye.lineTo(side * 12, -1);
    eye.lineTo(side * 3, -5);
    eye.lineTo(side * 6, 0);
    eye.closePath();
    path.holes.push(eye);
  }
  return path;
}
const monogram = emblem();
const enamel = new Color("#ff5309");
const porcelain = new Color("#e0edff");

function Matrix({ pattern, shot }: Pick<Props, "pattern" | "shot">) {
  const n = Math.sqrt(pattern.length),
    step = 3 / n,
    half = (n - 1) / 2;
  const tiles = useMemo(
    () =>
      Array.from(pattern, (bit, i) => {
        const x = (i % n) - half,
          y = half - Math.floor(i / n);
        const eye =
          Math.abs(x) >= half - 6 &&
          Math.abs(y) >= half - 6 &&
          (x < 0 || y > 0);
        const seed = noise(i);
        return {
          x: x * step,
          y: y * step,
          seed,
          angle: tau * noise(i + 798),
          z: noise(i + 800) * 6 - 1,
          visible: bit === "1" && !eye && (Math.abs(x) > 4 || Math.abs(y) > 4),
        };
      }).filter((b) => b.visible),
    [n, pattern, half, step],
  );
  const blocks = useRef<InstancedMesh>(null!);
  const eyes = useRef<Group>(null!);
  const logo = useRef<Group>(null!);
  const scratch = useMemo(() => new Object3D(), []);
  const tint = useMemo(() => new Color(), []);
  useFrame(() => {
    const t = shot.current.seconds;
    for (let i = 0; i < tiles.length; i++) {
      const { x, y, seed, angle, z } = tiles[i];
      const loose = 1 - curve(t, 0.01 + seed * 0.49, 0.65 + seed * 0.55);
      const phase = angle + loose * 1.4;
      const radius = loose * (1.3 + 4.6 * seed);
      const wave = Math.max(
        0,
        1 - Math.abs(y - 1.7 + curve(t, 0.95, 1.89) * 3.4) * 4,
      );
      scratch.position.set(
        x + Math.cos(phase) * radius,
        y + Math.sin(phase) * radius * 0.65,
        0.055 + loose * z + 0.05 * wave,
      );
      scratch.rotation.set(
        loose * angle,
        loose * (4 + seed * 3),
        loose * phase,
      );
      scratch.scale.setScalar(step * (1 + 0.18 * wave));
      scratch.updateMatrix();
      blocks.current.setMatrixAt(i, scratch.matrix);
      tint
        .copy(porcelain)
        .lerp(enamel, Math.min(1, loose * seed * 1.6 + wave * 0.94));
      blocks.current.setColorAt(i, tint);
    }
    blocks.current.instanceMatrix.needsUpdate = true;
    if (blocks.current.instanceColor)
      blocks.current.instanceColor.needsUpdate = true;
    eyes.current.children.forEach((eye, i) => {
      const f = 1 - curve(t, 0.1 + i * 0.1, 0.91 + i * 0.1);
      eye.position.z = 0.06 + f * (1.1 + i * 0.45);
      eye.rotation.y = f * (i === 1 ? 1.7 : -1.15);
      eye.rotation.z = f * 0.7;
    });
    const appear = curve(t, 0.66, 1.17);
    logo.current.scale.setScalar(0.012 * appear);
    logo.current.rotation.y = (1 - appear) * -2.4;
  });
  const corner = step * (half - 3);
  return (
    <>
      <instancedMesh
        args={[undefined, undefined, tiles.length]}
        ref={blocks}
        frustumCulled={false}
      >
        <extrudeGeometry
          args={[
            tile,
            { ...extrusion(0.54, 0.04), curveSegments: 2, bevelSegments: 1 },
          ]}
        />
        <meshStandardMaterial roughness={0.29} metalness={0.16} />
      </instancedMesh>
      <group ref={eyes}>
        {[
          [-corner, corner],
          [corner, corner],
          [-corner, -corner],
        ].map(([x, y], i) => (
          <group key={i} position={[x, y, 0.06]} scale={step}>
            {[finder, center].map((shape, j) => (
              <mesh key={j}>
                <extrudeGeometry args={[shape, extrusion(0.64, 0.08)]} />
                <meshStandardMaterial
                  color="#eff6ff"
                  metalness={0.14}
                  roughness={0.26}
                />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <group ref={logo} position={[0, 0, 0.1]}>
        <mesh>
          <extrudeGeometry args={[monogram, extrusion(2, 0.26)]} />
          <meshStandardMaterial
            color="#ff5207"
            emissive="#ff4400"
            emissiveIntensity={0.65}
          />
        </mesh>
      </group>
    </>
  );
}

// Procedural studio light strips reflect across the beveled edges as the camera turns.
const vertex = `
 varying vec3 n; varying vec3 v; varying vec3 p;
 void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  v=-mv.xyz;n=normalMatrix*normal;p=position;
  gl_Position=projectionMatrix*mv;
 }`;
const fragment = `
 varying vec3 n; varying vec3 v; varying vec3 p;
 uniform float glass;
 void main(){
  vec3 N=normalize(n),V=normalize(v),r=reflect(-V,N);
  float edge=pow(1.-max(0.,dot(N,V)),2.);
  float band=sin(6.*r.y+4.*r.x+1.4*p.x-.7*p.y);
  float strip=pow(abs(band),20.);
  float glow=pow(max(0.,dot(r,normalize(vec3(-.6,.8,.15)))),7.);
  vec3 chrome=vec3(.16,.135,.118)*(.35+band*.33)+vec3(.98,.80,.62)*(strip+edge*.5)+glow;
  chrome+=vec3(.98,.25,.035)*pow(max(0.,-r.y),8.);
  float line=smoothstep(.0,.018,p.y-p.x*.56+.1);
  vec3 tint=vec3(.019,.016,.019)+vec3(.25,.19,.14)*(line*.7+.25*p.y)+strip*.16+edge*.48;
  gl_FragColor=vec4(mix(chrome,tint,glass),mix(1.,.84,glass));
  #include <colorspace_fragment>
 }`;
function Finish({ glass = false }: { glass?: boolean }) {
  return (
    <shaderMaterial
      transparent={glass}
      uniforms={{ glass: { value: glass ? 1 : 0 } }}
      vertexShader={vertex}
      fragmentShader={fragment}
    />
  );
}
function shieldOutline() {
  const s = new Shape();
  s.moveTo(0, 0.93);
  s.bezierCurveTo(0.39, 0.74, 0.57, 0.73, 0.76, 0.68);
  s.quadraticCurveTo(0.82, 0.67, 0.82, 0.57);
  s.lineTo(0.82, 0.14);
  s.bezierCurveTo(0.82, -0.49, 0.34, -0.79, 0, -0.96);
  s.bezierCurveTo(-0.34, -0.79, -0.82, -0.49, -0.82, 0.14);
  s.lineTo(-0.82, 0.57);
  s.quadraticCurveTo(-0.82, 0.67, -0.76, 0.68);
  s.bezierCurveTo(-0.57, 0.73, -0.39, 0.74, 0, 0.93);
  return s;
}
const shield = shieldOutline();
const rim = shieldOutline();
const hole = new Path(shield.getPoints(20).map((p) => p.multiplyScalar(0.925)));
rim.holes.push(hole);
const tick = new Shape();
tick.moveTo(-0.48, 0.01);
tick.lineTo(-0.35, 0.15);
tick.lineTo(-0.1, -0.09);
tick.lineTo(0.36, 0.42);
tick.lineTo(0.49, 0.29);
tick.lineTo(-0.09, -0.37);
tick.closePath();
function Shield({ shot }: { shot: Props["shot"] }) {
  const shieldRef = useRef<Group>(null!);
  const check = useRef<Mesh>(null!);
  useFrame(() => {
    const t = shot.current.seconds;
    const drop = curve(t, 1.28, 1.89),
      dock = curve(t, 2.16, 3.14);
    const hit =
      Math.sin(Math.max(0, t - 1.89) * 19) *
      Math.exp(-Math.max(0, t - 1.89) * 8);
    const s = shieldRef.current;
    s.visible = t > 1.28;
    s.position.set(
      0.11 + 1.87 * dock + 0.21 * curve(t, 2.86, 3.52),
      5.5 * (1 - drop) -
        0.07 -
        0.14 * hit -
        1.46 * dock +
        0.24 * curve(t, 2.86, 3.52),
      1.04 + 1.7 * (1 - drop) - 0.55 * dock,
    );
    s.rotation.set(
      0.1 - 0.53 * (1 - drop),
      -1.76 * (1 - drop) + 0.15 + dock * 0.25,
      -0.03 + 0.28 * dock,
    );
    s.scale.setScalar(1.14 - 0.085 * hit - 0.38 * dock);
    check.current.scale.setScalar(curve(t, 1.82, 2.1));
  });
  return (
    <group ref={shieldRef}>
      <mesh>
        <extrudeGeometry args={[rim, extrusion(0.15, 0.025)]} />
        <Finish />
      </mesh>
      <mesh scale={0.94} position-z={0.02}>
        <extrudeGeometry args={[shield, extrusion(0.094, 0.024)]} />
        <Finish glass />
      </mesh>
      <mesh scale={0.92} position-z={0.148}>
        <extrudeGeometry args={[rim, extrusion(0.01, 0.004)]} />
        <meshBasicMaterial color="#fff0db" transparent opacity={0.54} />
      </mesh>
      <mesh position-z={0.19} ref={check}>
        <extrudeGeometry args={[tick, extrusion(0.05, 0.018)]} />
        <meshStandardMaterial
          color="#ff5a05"
          emissive="#ff5205"
          emissiveIntensity={0.84}
        />
      </mesh>
    </group>
  );
}
function Atmosphere({ shot }: { shot: Props["shot"] }) {
  const particles = useRef<Points>(null!);

  const dust = useMemo(() => {
    const geometry = new BufferGeometry();
    const coords = [],
      colors = [];
    for (let i = 0; i < 840; i++) {
      const angle = tau * noise(i);
      const r = 2.4 + noise(1400 + i) * 6;
      coords.push(
        Math.cos(angle) * r,
        Math.sin(angle) * r * 0.8,
        noise(i + 900) * 7 - 4,
      );
      colors.push(...new Color(i % 4 ? "#ff7428" : "#cfecff").toArray());
    }
    geometry.setAttribute("position", new Float32BufferAttribute(coords, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return geometry;
  }, []);
  useFrame(() => {
    const t = shot.current.seconds;
    const strike = curve(t, 1.86, 2.43);
    const opacity = 1 - curve(t, 2.6, 3.1);
    (particles.current.material as MeshBasicMaterial).opacity = opacity * 0.75;
    particles.current.rotation.z = t * 0.083;
    particles.current.scale.setScalar(0.94 + 0.5 * strike);
  });
  return (
    <>
      <points ref={particles} geometry={dust}>
        <pointsMaterial
          vertexColors
          size={0.014}
          transparent
          opacity={0.75}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </>
  );
}
const shineVertex = `
 varying vec2 offset;
 void main(){
   offset=uv*2.-1.;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const shineFragment = `
 varying vec2 offset;
 uniform float strength;
 void main(){
   vec2 a=abs(offset);
   float horizontal=exp(-a.y*90.-a.x*4.);
   float vertical=exp(-a.x*110.-a.y*8.);
   float halo=exp(-length(offset)*6.);
   float core=exp(-length(offset)*35.);
   vec3 light=vec3(1.,.32,.08)*(halo*.56+horizontal+.3*vertical)+vec3(1.,.85,.6)*core;
   vec3 c=light*strength;
   gl_FragColor=vec4(c,clamp(c.r,0.,1.));
 }`;
function Flare({
  shot,
  shield = false,
}: {
  shot: Props["shot"];
  shield?: boolean;
}) {
  const mesh = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null!);
  const uniforms = useMemo(() => ({ strength: { value: 0 } }), []);
  useFrame(() => {
    const t = shot.current.seconds;
    const hit = curve(t, 1.66, 1.89) * (1 - curve(t, 1.89, 2.42));
    const scan = curve(t, 0.95, 1.89);
    const strength = shield
      ? hit * 2.6
      : curve(t, 0.81, 1.06) * (1 - curve(t, 1.7, 1.9)) * 1.9;
    const flare = mesh.current;
    flare.visible = strength > 0;
    flare.material.uniforms.strength.value = strength;
    if (shield) flare.position.set(0.1, -0.37, 1.51);
    else flare.position.set(-1.68 + scan * 3.36, 1.7 - 3.4 * scan, 0.26);
  });
  return (
    <mesh ref={mesh} renderOrder={4}>
      <planeGeometry args={shield ? [6, 3] : [3.8, 1.8]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={shineVertex}
        fragmentShader={shineFragment}
        premultipliedAlpha
        transparent
        blending={AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

function Stage({ pattern, shot, ready, fail }: Props) {
  const root = useRef<Group>(null!);
  const plate = useRef<Group>(null!);
  const beam = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null!);
  const started = useRef(false);
  const dom = useThree((s) => s.gl.domElement);
  useEffect(() => {
    dom.addEventListener("webglcontextlost", fail);
    return () => dom.removeEventListener("webglcontextlost", fail);
  }, [dom, fail]);
  useFrame(({ viewport, size }) => {
    if (!started.current) {
      started.current = true;
      ready();
    }
    const { seconds: t, x, y, width } = shot.current;
    const arrive = curve(t, 0, 1.34);
    const glide = curve(t, 1.14, 2.96);
    const land = curve(t, 2.78, 3.56);
    const units = viewport.width / size.width;
    const scale = Math.min(viewport.height * 0.135, viewport.width * 0.189);
    const g = root.current;
    g.position.set(
      (x - size.width / 2) * units * land,
      viewport.height * 0.07 * (1 - land) +
        (size.height / 2 - y) * units * land,
      0,
    );
    g.scale.setScalar(
      scale * (1 - land) * (1.22 - 0.22 * arrive) +
        (land * width * units) / 3.06,
    );
    g.rotation.set(
      0.57 - 0.62 * arrive + 0.06 * glide - 0.17 * land,
      -1.05 + 1.31 * arrive - 0.51 * glide - 0.08 * land,
      0.32 - 0.29 * arrive - 0.12 * glide - 0.09 * land,
      "ZXY",
    );
    plate.current.position.z = -0.22 - (1 - curve(t, 0, 0.9)) * 1.25;
    beam.current.position.y = 1.7 - curve(t, 0.95, 1.89) * 3.4;
    beam.current.material.opacity =
      curve(t, 0.96, 1.1) * (1 - curve(t, 1.69, 1.89));
  });
  return (
    <>
      <ambientLight intensity={1.45} />
      <directionalLight position={[-3, 5, 4]} intensity={2.7} color="#f2f7ff" />
      <directionalLight
        position={[3, -2, 2]}
        intensity={1.05}
        color="#ffdcbb"
      />
      <group ref={root}>
        <group ref={plate}>
          <mesh position-z={-0.075}>
            <extrudeGeometry args={[caseShape, extrusion(0.13, 0.061)]} />
            <Finish />
          </mesh>
          <mesh position-z={0.055} scale={0.997}>
            <extrudeGeometry args={[caseShape, extrusion(0.04, 0.017)]} />
            <meshBasicMaterial color="#ff5c12" />
          </mesh>
          <mesh position-z={0.134}>
            <extrudeGeometry args={[caseShape, extrusion(0.06, 0.042)]} />
            <Finish />
          </mesh>
          <mesh position-z={0.198} scale={0.984}>
            <extrudeGeometry args={[caseShape, extrusion(0.035, 0.017)]} />
            <meshStandardMaterial
              color="#0e0d10"
              roughness={0.42}
              metalness={0.48}
            />
          </mesh>
        </group>
        <Matrix pattern={pattern} shot={shot} />
        <mesh position-z={0.24} ref={beam}>
          <planeGeometry args={[3.53, 0.018]} />
          <meshBasicMaterial
            color="#ffcc83"
            transparent
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <Shield shot={shot} />
        <Flare shot={shot} />
        <Flare shot={shot} shield />
      </group>
      <Atmosphere shot={shot} />
    </>
  );
}

export default function VaultScene(props: Props) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
      camera={{ position: [0, 0, 10], fov: 38, near: 0.1, far: 32 }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
