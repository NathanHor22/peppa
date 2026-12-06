import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, RoundedBox, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { C, SAMPLE_CHILD, SAMPLE_PLACE, type ObjectId } from './data';
import { finds, stage, type PartId, type SceneId } from './store';
import { drawPhoneApp, drawScreen } from './screen';
import { printMaterial } from './prints';

/* ------------------------------------------------------------------ */
/* Plush material: fleece sheen + a woven bump so light catches fabric */
/* ------------------------------------------------------------------ */

let fabricTex: THREE.CanvasTexture | null = null;
function fabric(): THREE.CanvasTexture {
  if (fabricTex) return fabricTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  // weave: alternating short over-under strokes
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const v = ((x / 4 + y / 4) % 2 === 0 ? 150 : 105) + Math.random() * 30;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 4, 2);
    }
  }
  // fuzz
  for (let i = 0; i < 2600; i++) {
    const v = 90 + Math.random() * 120;
    ctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  fabricTex = new THREE.CanvasTexture(c);
  fabricTex.wrapS = fabricTex.wrapT = THREE.RepeatWrapping;
  fabricTex.repeat.set(5, 5);
  return fabricTex;
}

function Plush({ color, sheen = '#ffffff' }: { color: string; sheen?: string }) {
  const bump = useMemo(fabric, []);
  return (
    <meshPhysicalMaterial
      color={color}
      roughness={0.92}
      sheen={1}
      sheenRoughness={0.42}
      sheenColor={sheen}
      bumpMap={bump}
      bumpScale={0.9}
    />
  );
}

/** A ring of running stitches: the seam that makes it read as sewn, not moulded. */
function Stitches({
  rx,
  ry,
  count,
  color = C.ink,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  size = 1,
  power = 2,
}: {
  power?: number;
  rx: number;
  ry: number;
  count: number;
  color?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  size?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const se = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / power);
      o.position.set(se(Math.cos(a)) * rx, se(Math.sin(a)) * ry, 0);
      const b = a + 0.001;
      const tangent = Math.atan2(se(Math.sin(b)) * ry - se(Math.sin(a)) * ry, se(Math.cos(b)) * rx - se(Math.cos(a)) * rx);
      o.rotation.set(0, 0, tangent + Math.PI / 2);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count, rx, ry, power]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} position={position} rotation={rotation}>
      <capsuleGeometry args={[0.014 * size, 0.045 * size, 3, 6]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* Scene layouts                                                        */
/* ------------------------------------------------------------------ */

type Pose = { p: [number, number, number]; s: number; ry?: number };
type Actor = 'plush' | 'proto' | 'cam' | 'book' | 'heart' | 'shelf' | 'stand' | ObjectId;

const HIDE: Pose = { p: [0, -0.4, 0], s: 0 };
const TOY_ROW: Record<ObjectId, [number, number, number]> = {
  bottle: [-1.72, 1.05, -0.6],
  hibiscus: [-0.86, 1.05, -0.6],
  cat: [0, 1.05, -0.6],
  ball: [0.86, 1.05, -0.6],
  knife: [1.72, 1.0, -0.6],
};
const AROUND: [number, number, number][] = [
  [-1.6, -1.15, 0.3],
  [1.6, -1.15, 0.3],
  [-1.9, 0.35, -0.4],
  [1.9, 0.35, -0.4],
];

/** Where everything stands in each scene. The plush tells the story; the prototype proves it. */
function layout(scene: SceneId, actor: Actor, found: string[]): Pose {
  const toyIdx = found.indexOf(actor);
  switch (scene) {
    case 'hello':
    case 'problem':
    case 'one':
    case 'close':
      return actor === 'plush' ? { p: [0, -0.1, 0], s: 1.08 } : HIDE;
    case 'camera':
      return actor === 'cam' ? { p: [0, 0, 0], s: 1.5, ry: -0.35 } : HIDE;
    case 'teacher':
      if (actor === 'cam') return { p: [-1.3, 0.95, -0.4], s: 0.75, ry: -0.3 };
      if (actor === 'book') return { p: [0.25, -0.35, 0.2], s: 1.3, ry: 0.25 };
      return HIDE;
    case 'guardian':
      if (actor === 'cam') return { p: [-1.45, 0.85, -0.4], s: 0.7, ry: -0.3 };
      if (actor === 'book') return { p: [1.45, 0.85, -0.4], s: 0.75, ry: 0.3 };
      if (actor === 'heart') return { p: [0, -0.55, 0.3], s: 1.25 };
      return HIDE;
    case 'snap':
      if (actor === 'proto') return { p: [0, -0.95, 0.9], s: 1.2 };
      if (actor === 'shelf') return { p: [0, 0.66, -0.6], s: 1 };
      if (actor in TOY_ROW) return { p: TOY_ROW[actor as ObjectId], s: 0.92 };
      return HIDE;
    case 'quest':
      return actor === 'proto' ? { p: [0, -0.1, 0.2], s: 1.45 } : HIDE;
    case 'finds':
      if (actor === 'proto') return { p: [0, -0.1, 0.2], s: 1.15 };
      if (toyIdx >= 0 && toyIdx < AROUND.length) return { p: AROUND[toyIdx], s: 0.85 };
      return HIDE;
    case 'careful':
      if (actor === 'proto') return { p: [-1.1, -0.25, 0.3], s: 1.0, ry: 0.3 };
      if (actor === 'knife') return { p: [-0.2, -1.78, 1.1], s: 0.9 };
      if (actor === 'stand') return { p: [1.3, -0.9, 0.1], s: 1.3, ry: -0.22 };
      return HIDE;
    case 'today':
      return actor === 'proto' ? { p: [0, 0, 0], s: 1.55 } : HIDE;
    case 'inside':
      return actor === 'proto' ? { p: [0.05, 0.05, 0], s: 1.2 } : HIDE;
    case 'film':
      return HIDE;
    case 'dream':
      // the prototype shrinks into the plush: same brain, new body
      if (actor === 'plush') return { p: [0, -0.1, 0], s: 1.08 };
      if (actor === 'proto') return { p: [0, 0.0, 0.4], s: 0 };
      return HIDE;
  }
}

/** Moves a group toward its pose for the current scene, then lets children animate inside it. */
function Actor({ id, children }: { id: Actor; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const st = stage.get();
    const pose = layout(st.scene, id, finds.get());
    const k = st.reducedMotion ? 1 : 1 - Math.exp(-dt * 6);
    g.position.x += (pose.p[0] - g.position.x) * k;
    g.position.y += (pose.p[1] - g.position.y) * k;
    g.position.z += (pose.p[2] - g.position.z) * k;
    const s = g.scale.x + (pose.s - g.scale.x) * k;
    g.scale.setScalar(Math.max(s, 0.0001));
    g.rotation.y += ((pose.ry ?? 0) - g.rotation.y) * k;
    g.visible = s > 0.01;
  });
  return (
    <group ref={ref} scale={0.0001}>
      {children}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The two Peppas, both sculpted in Blender (see /blender):             */
/* the plush we're making, and the working prototype as it is today.   */
/* ------------------------------------------------------------------ */

const MODEL = (name: string) => `${import.meta.env.BASE_URL}models/${name}.glb`;

let screenTex: THREE.CanvasTexture | null = null;
let screenCtx: CanvasRenderingContext2D | null = null;
let screenDrawnAt = -1;

/** One live screen texture, shared by both models. */
function usePeppaScreen() {
  if (!screenTex) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    screenCtx = canvas.getContext('2d')!;
    screenTex = new THREE.CanvasTexture(canvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = 4;
    screenTex.flipY = false; // glTF UVs run top-down
  }
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t - screenDrawnAt < 1 / 30 || !screenCtx || !screenTex) return;
    screenDrawnAt = t;
    const st = stage.get();
    drawScreen(screenCtx, {
      mode: st.screen,
      find: st.screenFind,
      selected: st.selected,
      t,
      sinceSnap: (performance.now() - st.snapAt) / 1000,
      look: st.pointer,
      viewfinder: st.scene === 'snap',
      found: finds.get(),
      child: SAMPLE_CHILD,
    });
    screenTex.needsUpdate = true;
  });
  return screenTex!;
}

const FABRIC: Record<string, [string, string]> = {
  plush_yellow: [C.yellow, '#FFF3B8'],
  plush_yellow_deep: ['#F2B705', '#FFE9A0'],
  plush_pink: [C.pink, '#FFE0DA'],
  plush_orange: [C.orange, '#FFD2B0'],
  plush_blue: [C.blue, '#BFD6FF'],
  plush_green: [C.green, '#BFE8CC'],
  felt_cream: [C.paper, '#FFFFFF'],
};

let worldFabric: THREE.Texture | null = null;
/** The weave at a fixed size in world units, matching the box-projected UVs from Blender. */
function fabricWorld() {
  if (worldFabric) return worldFabric;
  worldFabric = fabric().clone();
  worldFabric.repeat.set(3.2, 3.2);
  worldFabric.needsUpdate = true;
  return worldFabric;
}

function plushMaterial(name: string): THREE.Material | null {
  const f = FABRIC[name];
  if (f) {
    return new THREE.MeshPhysicalMaterial({
      color: f[0],
      roughness: 0.95,
      sheen: 1,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(f[1]),
      bumpMap: fabricWorld(),
      bumpScale: 1.1,
    });
  }
  if (name.startsWith('thread')) return new THREE.MeshStandardMaterial({ color: name.endsWith('cream') ? '#B9A98A' : '#A87C00', roughness: 0.8 });
  if (name === 'lens_glass') return new THREE.MeshPhysicalMaterial({ color: '#1B2430', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05 });
  return null;
}

/** Clone a loaded scene and swap Blender's stand-in materials for the site's own. */
function useModel(name: string, swap: (m: THREE.Material) => THREE.Material | null) {
  const { scene } = useGLTF(MODEL(name), false, true);
  return useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const next = swap(mesh.material as THREE.Material);
      if (next) mesh.material = next;
    });
    return root;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);
}

function PlushPeppa() {
  const body = useRef<THREE.Group>(null);
  const tex = usePeppaScreen();
  const root = useModel('peppa-plush', (m) =>
    m.name === 'screen' ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : plushMaterial(m.name),
  );
  const nodes = useMemo(() => {
    const get = (n: string) => root.getObjectByName(n) ?? null;
    const ears = (['L', 'R'] as const).map((s) => {
      const ear = get(`Ear${s}`);
      const inner = get(`EarInner${s}`);
      if (ear && inner) ear.attach(inner); // the pink patch is sewn on, so it moves with the ear
      return ear;
    });
    const arms = [get('ArmL'), get('ArmR')];
    const shutter = get('Shutter');
    return { ears, arms, shutter, shutterY: shutter?.position.y ?? 0, earRot: ears.map((e) => e?.rotation.z ?? 0), armRot: arms.map((a) => a?.rotation.z ?? 0) };
  }, [root]);

  useFrame(({ clock }, dt) => {
    const g = body.current;
    if (!g) return;
    const st = stage.get();
    const t = clock.elapsedTime;
    const since = (performance.now() - st.snapAt) / 1000;
    const calm = st.reducedMotion;

    const squash = calm || since > 1.2 ? 0 : Math.exp(-since * 6) * Math.cos(since * 22) * 0.14;
    // breathing: a stuffed toy settles a little, it doesn't float
    const breathe = calm ? 0 : Math.sin(t * 1.6) * 0.012;
    g.scale.set(1 + squash * 0.6 + breathe, 1 - squash - breathe, 1 + squash * 0.6 + breathe);
    g.position.y = calm ? 0 : Math.abs(Math.sin(t * 0.9)) * 0.035;

    const back = st.scene === 'problem';
    const yaw = (back ? Math.PI * 0.82 : 0) + st.pointer.x * 0.32;
    const pitch = -st.pointer.y * 0.12;
    const k = calm ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 3.5);
    g.rotation.y += (yaw - g.rotation.y) * k;
    g.rotation.x += (pitch - g.rotation.x) * k;
    g.rotation.z = calm ? 0 : Math.sin(t * 1.1) * 0.02;

    // ears flick now and then, arms sway; secondary motion sells the stuffing
    const flick = (side: number) => {
      const cycle = (t + side * 1.9) % 5.3;
      return cycle < 0.6 ? Math.sin(cycle * 18) * Math.exp(-cycle * 6) * 0.35 : 0;
    };
    nodes.ears.forEach((e, i) => {
      if (!e) return;
      const s = i === 0 ? 1 : -1;
      e.rotation.z = nodes.earRot[i] + (calm ? 0 : s * (Math.sin(t * 1.6 + i) * 0.03 + flick(i) + squash * 0.8));
    });
    nodes.arms.forEach((a, i) => {
      if (!a) return;
      const s = i === 0 ? -1 : 1;
      a.rotation.z = nodes.armRot[i] + (calm ? 0 : s * (Math.sin(t * 1.6 + 0.6) * 0.05 - squash));
    });
    if (nodes.shutter) nodes.shutter.position.y = nodes.shutterY - (since < 0.18 ? 0.05 : 0);
  });

  return (
    <group ref={body}>
      <primitive object={root} />
    </group>
  );
}

/** Yaw and pitch that show each part best in the exploded view. */
const PART_VIEW: Record<PartId, [number, number]> = {
  screen: [-0.45, 0.12],
  shutter: [-0.3, 0.45],
  camera: [0.55, 0.15],
  chip: [-0.6, 0.3],
  memory: [-0.6, 0.3],
  audio: [-0.75, 0.1],
  battery: [-0.45, -0.25],
};

const FOCUS: Record<string, string> = {
  screen: 'Screen',
  shutter: 'FnButton',
  camera: 'LensGlass',
  chip: 'Esp32S31',
  memory: 'Psram',
  audio: 'SpeakerHolder',
  battery: 'Battery',
};

type PartNode = { node: THREE.Object3D; id: string; dir: THREE.Vector3; center: THREE.Vector3 };

function Prototype() {
  const tex = usePeppaScreen();
  const turnRef = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Group>(null);
  const spread = useRef(0);
  const root = useModel('peppa-prototype', (m) => {
    if (m.name === 'screen') return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    if (m.name === 'lens_glass') return plushMaterial(m.name);
    const print = printMaterial(m.name);
    if (print) return print;
    // full metals mirror a near-empty studio and go black; keep them reading as silver and gold
    if (m.name === 'proto_metal') return new THREE.MeshStandardMaterial({ color: '#C3C9CF', metalness: 0.55, roughness: 0.3 });
    if (m.name === 'proto_gold') return new THREE.MeshStandardMaterial({ color: '#D9B25A', metalness: 0.5, roughness: 0.3 });
    // matte black plastic: lifted just enough that its edges catch the light
    if (m.name.startsWith('proto_shell')) return new THREE.MeshPhysicalMaterial({ color: m.name.endsWith('edge') ? '#3A3F46' : '#2B2F35', roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    return null;
  });
  const parts = useMemo(() => {
    const out: PartNode[] = [];
    root.updateMatrixWorld(true);
    root.children.forEach((n) => {
      const ex = n.userData.explode as number[] | undefined;
      if (!n.name.startsWith('Part_') || !ex) return;
      const id = n.userData.label as string;
      // aim the lock-on ring at the piece people recognise (the lens, the chip), not the group's middle
      const focus = (FOCUS[id] && n.getObjectByName(FOCUS[id])) || n;
      const box = new THREE.Box3().setFromObject(focus);
      out.push({ node: n, id, dir: new THREE.Vector3(ex[0], ex[1], ex[2]), center: box.getCenter(new THREE.Vector3()) });
    });
    return out;
  }, [root]);
  const hinge = useMemo(() => root.getObjectByName('CamHinge') ?? null, [root]);
  const flipAmt = useRef(0);

  useFrame(({ clock }, dt) => {
    const st = stage.get();
    const t = clock.elapsedTime;
    const calm = st.reducedMotion;
    const k = calm ? 1 : 1 - Math.exp(-dt * 4);
    const inside = st.scene === 'inside';
    spread.current += ((inside ? 1 : 0) - spread.current) * k;

    // the camera flips round its hinge: open in the toybox (lens toward the toys), or when the visitor asks
    const open = st.scene === 'snap' || (st.scene === 'today' && st.flip);
    flipAmt.current += ((open ? 1 : 0) - flipAmt.current) * (calm ? 1 : 1 - Math.exp(-dt * 3.2));
    if (hinge) hinge.rotation.y = flipAmt.current * Math.PI;

    parts.forEach((p) => {
      const pop = inside && p.id === st.part ? 0.22 : 0;
      const target = p.dir.clone().multiplyScalar(spread.current * 1.2).add(p.dir.clone().normalize().multiplyScalar(pop));
      p.node.position.lerp(target, k);
    });

    const g = turnRef.current;
    if (g) {
      let yaw = 0;
      let pitch = 0;
      if (st.scene === 'today') {
        yaw = st.turn + (calm ? 0 : Math.sin(t * 0.6) * 0.06);
        pitch = 0.06;
      } else if (inside) {
        // turn the device so the chosen part faces the visitor
        [yaw, pitch] = PART_VIEW[st.part];
      } else if (st.scene === 'snap') {
        yaw = -Math.atan2(TOY_ROW[st.selected][0], 2.2) * 0.45;
        pitch = -0.12;
      } else {
        yaw = st.pointer.x * 0.25;
        pitch = -st.pointer.y * 0.1;
      }
      const kr = calm ? 1 : 1 - Math.exp(-dt * 5);
      g.rotation.y += (yaw - g.rotation.y) * kr;
      g.rotation.x += (pitch - g.rotation.x) * kr;
      const since = (performance.now() - st.snapAt) / 1000;
      const kick = calm || since > 0.8 ? 0 : Math.exp(-since * 7) * Math.sin(since * 30) * 0.05;
      g.position.y = (calm ? 0 : Math.sin(t * 1.4) * 0.03) + kick;
    }

    // lock-on ring follows the chosen part, like the toybox ring follows a toy
    const r = ring.current;
    if (r) {
      const sel = parts.find((p) => p.id === st.part);
      r.visible = inside && spread.current > 0.6 && !!sel;
      if (sel) {
        const pos = sel.center.clone().add(sel.node.position);
        r.position.lerp(pos, calm ? 1 : 0.2);
        // keep the ring facing the visitor while the device turns under it
        r.quaternion.copy(g ? g.quaternion.clone().invert() : r.quaternion);
        r.rotateZ(calm ? 0 : t * 0.5);
      }
    }
  });

  return (
    <group ref={turnRef}>
      <primitive object={root} />
      <group ref={ring} scale={0.62}>
        {/* drawn on top, so a part tucked behind another is still marked */}
        <mesh renderOrder={10}>
          <torusGeometry args={[0.48, 0.035, 12, 64]} />
          <meshBasicMaterial color={C.yellow} depthTest={false} transparent />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          return (
            <mesh key={i} renderOrder={10} position={[Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0]} rotation={[0, 0, a + Math.PI / 2]}>
              <capsuleGeometry args={[0.035, 0.12, 4, 8]} />
              <meshBasicMaterial color={C.ink} depthTest={false} transparent />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

useGLTF.preload(MODEL('peppa-plush'), false, true);
useGLTF.preload(MODEL('peppa-prototype'), false, true);

/* ------------------------------------------------------------------ */
/* The three ideas: camera, teacher, guardian                          */
/* ------------------------------------------------------------------ */

function Bob({ children, speed = 1.4, amp = 0.06, phase = 0 }: { children: ReactNode; speed?: number; amp?: number; phase?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || stage.get().reducedMotion) return;
    const t = clock.elapsedTime * speed + phase;
    ref.current.position.y = Math.sin(t) * amp;
    ref.current.rotation.z = Math.sin(t * 0.8) * 0.05;
  });
  return <group ref={ref}>{children}</group>;
}

function PlushCamera() {
  return (
    <Bob>
      <RoundedBox args={[1.2, 0.82, 0.55]} radius={0.24} smoothness={5}>
        <Plush color={C.blue} sheen="#BFD6FF" />
      </RoundedBox>
      <mesh position={[0, -0.02, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.27, 0.3, 0.18, 32]} />
        <Plush color={C.paper} />
      </mesh>
      <mesh position={[0, -0.02, 0.4]}>
        <circleGeometry args={[0.17, 32]} />
        <meshPhysicalMaterial color="#1B2430" roughness={0.1} clearcoat={1} />
      </mesh>
      <Stitches rx={0.36} ry={0.36} count={26} position={[0, -0.02, 0.395]} color={C.blue} />
      <mesh position={[0.36, 0.46, 0]} scale={[1.3, 0.6, 1.3]}>
        <sphereGeometry args={[0.11, 20, 14]} />
        <Plush color={C.orange} />
      </mesh>
    </Bob>
  );
}

function pageTexture(lines: { text: string; color: string; font: string }[]) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, 256, 320);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => {
    ctx.font = l.font;
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, 128, 90 + i * 110);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function PlushBook() {
  const [left, right] = useMemo(
    () => [
      pageTexture([
        { text: 'A', color: C.ink, font: "700 120px Fredoka, sans-serif" },
        { text: 'apa?', color: C.blue, font: "700 64px Fredoka, sans-serif" },
      ]),
      pageTexture([
        { text: '字', color: C.red, font: "700 110px 'Noto Sans SC','Microsoft YaHei',sans-serif" },
        { text: 'what?', color: C.green, font: "700 60px Fredoka, sans-serif" },
      ]),
    ],
    [],
  );
  return (
    <Bob phase={1}>
      <group rotation={[-0.35, 0, 0]}>
        {[-1, 1].map((s) => (
          <group key={s} rotation={[0, s * -0.32, 0]}>
            <RoundedBox args={[0.78, 1.0, 0.12]} radius={0.05} smoothness={4} position={[s * 0.4, 0, -0.04]}>
              <Plush color={C.green} />
            </RoundedBox>
            <mesh position={[s * 0.4, 0, 0.03]}>
              <planeGeometry args={[0.66, 0.86]} />
              <meshStandardMaterial map={s < 0 ? left : right} roughness={1} />
            </mesh>
          </group>
        ))}
      </group>
    </Bob>
  );
}

function PlushHeart() {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.55);
    s.bezierCurveTo(-0.15, -0.38, -0.62, -0.12, -0.62, 0.2);
    s.bezierCurveTo(-0.62, 0.48, -0.36, 0.62, -0.18, 0.62);
    s.bezierCurveTo(-0.06, 0.62, 0, 0.52, 0, 0.44);
    s.bezierCurveTo(0, 0.52, 0.06, 0.62, 0.18, 0.62);
    s.bezierCurveTo(0.36, 0.62, 0.62, 0.48, 0.62, 0.2);
    s.bezierCurveTo(0.62, -0.12, 0.15, -0.38, 0, -0.55);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.14,
      bevelSegments: 10,
      curveSegments: 32,
    });
    g.center();
    return g;
  }, []);
  return (
    <Bob phase={2}>
      <mesh geometry={geo}>
        <Plush color={C.red} sheen="#FFC2BC" />
      </mesh>
    </Bob>
  );
}

/* ------------------------------------------------------------------ */
/* Toybox                                                               */
/* ------------------------------------------------------------------ */

function Toy({ id }: { id: ObjectId }) {
  switch (id) {
    case 'bottle':
      return (
        <group>
          <mesh>
            <capsuleGeometry args={[0.24, 0.42, 10, 24]} />
            <Plush color="#5FA2F5" sheen="#DDEBFF" />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.25, 0.25, 0.18, 32]} />
            <Plush color={C.paper} />
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.12, 0.13, 0.12, 24]} />
            <Plush color="#1F5FC4" />
          </mesh>
        </group>
      );
    case 'hibiscus':
      return (
        <group rotation={[0.5, 0, 0]}>
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0]} rotation={[0, 0, a]} scale={[1.2, 0.85, 0.3]}>
                <sphereGeometry args={[0.2, 24, 16]} />
                <Plush color={i % 2 ? '#E0382E' : '#EE4A3D'} />
              </mesh>
            );
          })}
          <mesh position={[0, 0, 0.05]}>
            <sphereGeometry args={[0.09, 16, 12]} />
            <Plush color="#9C1E1A" />
          </mesh>
          <mesh position={[0.06, 0.08, 0.2]} rotation={[0.6, 0, -0.5]}>
            <capsuleGeometry args={[0.025, 0.22, 4, 8]} />
            <Plush color={C.yellow} />
          </mesh>
          <mesh position={[0, -0.32, -0.08]} rotation={[-0.5, 0, 0]}>
            <capsuleGeometry args={[0.035, 0.3, 4, 8]} />
            <Plush color={C.green} />
          </mesh>
        </group>
      );
    case 'cat':
      return (
        <group>
          <mesh position={[0, -0.22, 0]} scale={[1.1, 0.8, 1]}>
            <sphereGeometry args={[0.28, 24, 16]} />
            <Plush color="#F0A04B" />
          </mesh>
          <mesh position={[0, 0.16, 0.04]}>
            <sphereGeometry args={[0.3, 32, 24]} />
            <Plush color="#F0A04B" sheen="#FFE0B8" />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.17, 0.42, 0.02]} rotation={[0, 0, -s * 0.35]}>
              <coneGeometry args={[0.1, 0.18, 16]} />
              <Plush color="#F0A04B" />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={`e${s}`} position={[s * 0.1, 0.2, 0.31]}>
              <sphereGeometry args={[0.035, 12, 8]} />
              <meshStandardMaterial color={C.ink} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 0.12, 0.33]}>
            <sphereGeometry args={[0.025, 12, 8]} />
            <Plush color={C.pink} />
          </mesh>
          <mesh position={[0.3, -0.2, -0.15]} rotation={[0, 0, -0.9]}>
            <capsuleGeometry args={[0.05, 0.3, 4, 8]} />
            <Plush color="#E08A35" />
          </mesh>
        </group>
      );
    case 'ball':
      return (
        <group rotation={[0.3, 0.4, 0.2]}>
          <mesh>
            <sphereGeometry args={[0.32, 32, 24]} />
            <Plush color={C.red} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.315, 0.05, 12, 48]} />
            <Plush color={C.yellow} />
          </mesh>
          <mesh>
            <torusGeometry args={[0.315, 0.05, 12, 48]} />
            <Plush color={C.blue} />
          </mesh>
        </group>
      );
    case 'knife':
      return (
        <group rotation={[0, 0, 0.5]}>
          <RoundedBox args={[0.5, 0.15, 0.05]} radius={0.024} smoothness={3} position={[-0.12, 0, 0]}>
            <Plush color="#C7CDD3" sheen="#ffffff" />
          </RoundedBox>
          <mesh position={[0.26, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.06, 0.22, 6, 12]} />
            <Plush color="#6B4325" />
          </mesh>
        </group>
      );
  }
}

/** Lock-on ring with inward ticks; snaps onto whichever toy is chosen. */
function LockRing() {
  const ref = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const lastSel = useRef<ObjectId | null>(null);
  const selAt = useRef(0);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const st = stage.get();
    const now = clock.elapsedTime;
    if (lastSel.current !== st.selected) {
      lastSel.current = st.selected;
      selAt.current = now;
    }
    const show = st.scene === 'snap';
    const target = TOY_ROW[st.selected];
    g.visible = show;
    const k = st.reducedMotion ? 1 : 0.22;
    g.position.x += (target[0] - g.position.x) * k;
    g.position.y += (target[1] - g.position.y) * k;
    g.position.z = target[2] + 0.42;
    const since = now - selAt.current;
    const s = st.reducedMotion ? 1 : 1 + Math.max(0, 0.5 - since * 2.4) + Math.sin(now * 3) * 0.02;
    g.scale.setScalar(s);
    g.rotation.z = st.reducedMotion ? 0 : now * 0.4;
    if (flash.current) {
      const fs = (performance.now() - st.snapAt) / 1000;
      flash.current.visible = show && fs < 0.5 && !st.reducedMotion;
      flash.current.scale.setScalar(1 + fs * 2.4);
      (flash.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 - fs * 1.6);
    }
  });
  return (
    <group ref={ref}>
      <mesh>
        <torusGeometry args={[0.48, 0.035, 12, 64]} />
        <meshStandardMaterial color={C.yellow} emissive={C.yellow} emissiveIntensity={0.35} roughness={0.6} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0]} rotation={[0, 0, a + Math.PI / 2]}>
            <capsuleGeometry args={[0.03, 0.1, 4, 8]} />
            <meshStandardMaterial color={C.ink} />
          </mesh>
        );
      })}
      <mesh ref={flash}>
        <ringGeometry args={[0.44, 0.52, 48]} />
        <meshBasicMaterial color={C.paper} transparent opacity={0} />
      </mesh>
    </group>
  );
}

function Shelf() {
  return (
    <RoundedBox args={[4.4, 0.18, 0.9]} radius={0.08} smoothness={4} receiveShadow>
      <Plush color="#D9A66B" sheen="#FFE3C0" />
    </RoundedBox>
  );
}

/* ------------------------------------------------------------------ */
/* The parent's phone on a nightstand                                   */
/* ------------------------------------------------------------------ */

function NightstandPhone() {
  const phone = useRef<THREE.Group>(null);
  const { ctx, tex } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 960;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { ctx, tex };
  }, []);
  const last = useRef(0);
  useFrame(({ clock }) => {
    const st = stage.get();
    const t = clock.elapsedTime;
    if (t - last.current > 1 / 20) {
      last.current = t;
      drawPhoneApp(ctx, st.phone, t, SAMPLE_CHILD, SAMPLE_PLACE, finds.get());
      tex.needsUpdate = true;
    }
    const since = (performance.now() - st.phoneAt) / 1000;
    const buzzing = (st.phone === 'danger' || st.phone === 'sos' || st.phone === 'safe') && since < (st.phone === 'sos' ? 6 : 1.6) && !st.reducedMotion;
    if (phone.current) {
      phone.current.rotation.z = buzzing ? Math.sin(t * 70) * 0.05 : 0;
      phone.current.position.x = buzzing ? Math.sin(t * 55) * 0.015 : 0;
    }
  });
  return (
    <group>
      <RoundedBox args={[1.5, 0.95, 0.9]} radius={0.16} smoothness={4} position={[0, -0.52, 0]}>
        <Plush color="#D9A66B" sheen="#FFE3C0" />
      </RoundedBox>
      <RoundedBox args={[1.2, 0.34, 0.06]} radius={0.05} smoothness={3} position={[0, -0.5, 0.46]}>
        <Plush color="#C28A4E" />
      </RoundedBox>
      <mesh position={[0, -0.5, 0.5]}>
        <sphereGeometry args={[0.06, 16, 12]} />
        <Plush color={C.yellow} />
      </mesh>
      <group ref={phone} position={[0, 0.72, 0.05]} rotation={[-0.12, 0, 0]} scale={1.45}>
        <group>
          <RoundedBox args={[0.62, 1.1, 0.1]} radius={0.06} smoothness={4}>
            <meshPhysicalMaterial color="#2A3340" roughness={0.35} clearcoat={0.6} />
          </RoundedBox>
          <mesh position={[0, 0, 0.052]}>
            <planeGeometry args={[0.54, 1.0]} />
            <meshBasicMaterial map={tex} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Canvas                                                               */
/* ------------------------------------------------------------------ */

const FLOOR: Partial<Record<SceneId, number>> = { hello: -1.3, problem: -1.3, one: -1.3, close: -1.3, dream: -1.3, snap: -1.7, careful: -1.75, today: -1.15, inside: -1.55, finds: -0.95, quest: -0.95 };

/** The soft shadow sits just under whatever is on stage, so nothing floats. */
function Floor() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = stage.get();
    const y = FLOOR[st.scene] ?? -1.35;
    g.position.y += (y - g.position.y) * (st.reducedMotion ? 1 : 0.08);
  });
  return (
    <group ref={ref} position={[0, -1.5, 0]}>
      <ContactShadows opacity={0.28} scale={8} blur={2.8} far={3} color="#6B5634" />
    </group>
  );
}

function Fit({ children }: { children: ReactNode }) {
  const { viewport } = useThree();
  const s = Math.min(viewport.width / 5.0, viewport.height / 5.2);
  return <group scale={s}>{children}</group>;
}

export default function Stage() {
  return (
    <Canvas
      shadows={false}
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.25, 8], fov: 35 }}
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
    >
      <hemisphereLight args={['#FFF7E6', '#C9B79C', 1.1]} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} color="#FFF1DA" />
      <directionalLight position={[-4, 2, -3]} intensity={0.6} color="#CFE3FF" />
      <Environment resolution={128}>
        <Lightformer intensity={1.6} position={[0, 4, 4]} scale={[6, 3, 1]} color="#FFF6E5" />
        <Lightformer intensity={0.8} position={[-5, 0, 2]} scale={[3, 6, 1]} color="#E8F1FF" />
        <Lightformer intensity={0.6} position={[5, 1, -2]} scale={[3, 6, 1]} color="#FFE6D6" />
      </Environment>
      <Fit>
        <Suspense fallback={null}>
          <Actor id="plush">
            <PlushPeppa />
          </Actor>
          <Actor id="proto">
            <Prototype />
          </Actor>
        </Suspense>
        <Actor id="cam">
          <PlushCamera />
        </Actor>
        <Actor id="book">
          <PlushBook />
        </Actor>
        <Actor id="heart">
          <PlushHeart />
        </Actor>
        <Actor id="shelf">
          <Shelf />
        </Actor>
        {(['bottle', 'hibiscus', 'cat', 'ball', 'knife'] as ObjectId[]).map((id, i) => (
          <Actor key={id} id={id}>
            <Bob phase={i * 1.3} amp={0.04} speed={1.8}>
              <Toy id={id} />
            </Bob>
          </Actor>
        ))}
        <LockRing />
        <Actor id="stand">
          <NightstandPhone />
        </Actor>
        <Floor />
      </Fit>
    </Canvas>
  );
}

