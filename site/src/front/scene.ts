import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Points, PointsMaterial, Scene, Vector3, WebGLRenderer,
} from 'three';
import { PARTS, type Part } from '../../../content/schema.ts';
import { GROUND } from './body.ts';
import { clamp } from './curve.ts';
import { REST, speed, type Hold } from './gait.ts';
import { AROUND, makePlain } from './light.ts';
import { makeModel } from './model.ts';
import { slower, SMALL_PX, startPace } from './pace.ts';
import { FAR, makePlace } from './plain.ts';
import type { Scene3D } from './scene-type.ts';
import { STACKED } from './screen.ts';

/** turn, tilt and distance of the camera, and the point it looks at. */
export type View = [turn: number, tilt: number, distance: number, x: number, y: number, z: number];

/** How to look at each part, which way it faces, and how much of the wombat around it stays lit. `middle` shows the whole animal. */
const LOOKS: Record<Part, { turn: number; tilt: number; far: number; faces: [number, number, number]; size: number; middle?: true }> = {
  nose: { turn: 1.12, tilt: 0.16, far: 7.4, faces: [1, 0.1, 0], size: 2.6 },
  ears: { turn: 0.95, tilt: 0.26, far: 7, faces: [0.4, 0.8, 0.5], size: 2.3 },
  claws: { turn: 0.85, tilt: 0.3, far: 7, faces: [0.5, 0.4, 0.8], size: 2.2 },
  legs: { turn: 0.28, tilt: 0.1, far: 17, faces: [0, 0, 1], size: 9, middle: true },
  fur: { turn: 0.25, tilt: 0.34, far: 8.4, faces: [0, 1, 0.3], size: 2.8 },
  behind: { turn: -1.05, tilt: 0.2, far: 12.5, faces: [-1, 0.4, 0.2], size: 4.6 },
};
/** The parts that have a twin on the wombat's other side. */
const TWINS = new Set<Part>(['ears', 'claws', 'legs']);
const WHOLE_TURN = 2 * Math.PI;
/** How much of the plain the camera sees across, for each unit of distance on a square stage. */
const SEEN = 2 * Math.tan((15 * Math.PI) / 180);
/** Room for a dot and its name at the right edge. */
const EDGE_PX = 60;
/** Below this share of an upright stage are the row of names and the hint. */
const FLOOR = 0.85;
/** The camera stays this far above the ground. */
const LOWEST = GROUND + 0.5;

/** The part of the stage that words cover, as shares of its size: up to `right` when they are beside the wombat. Otherwise from `top` to `bottom`: a card below the wombat, or the introduction above it. */
export interface Covered { right: number; top: number; bottom: number }
/** A picture that takes longer than this, a little under 30 a second, is made easier to draw. */
const SLOW_MS = 35;
/** A device without a graphics card draws at most every second screen, so the rest of the page stays quick. */
const WEAK_MS = 30;

const any = (a: number, b: number) => a + Math.random() * (b - a);

function roundPicture(paint: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  paint(canvas.getContext('2d')!);
  return new CanvasTexture(canvas);
}
const softDot = () => roundPicture((g) => {
  const glow = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  for (const [at, alpha] of [[0, 1], [0.5, 0.6], [1, 0]] as const) glow.addColorStop(at, `rgb(255 255 255 / ${alpha})`);
  g.fillStyle = glow;
  g.fillRect(0, 0, 64, 64);
});
/** Draws the wombat on its plain, on a canvas that already has a WebGL context. */
export function mountScene(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, { calm, weak = false, covered = () => ({ right: 0, top: 1, bottom: 0 }), onLost }: { calm: boolean; weak?: boolean; covered?: () => Covered; onLost: () => void }): Scene3D & { pose(view: View): void } {
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new Scene();
  const fog = scene.fog = new Fog(FAR, 13, 38);
  const camera = new PerspectiveCamera(30, 1, 0.1, 200);
  const light = (colour: string, strength: number, x: number, y: number, z: number) => { const l = new DirectionalLight(colour, strength); l.position.set(x, y, z); scene.add(l); return l; };
  scene.add(new HemisphereLight('#d9cdf5', '#8a4a30', 1.9));
  light('#ffd3a8', 2.1, 4, 7, 7);
  // The glow of the sky where the sun went down.
  light('#ff9a5c', 2.6, 4, 3.2, -9);
  const lamp = light('#fff0e2', 0.7, 0, 0, 9);

  const small = innerWidth <= SMALL_PX || weak;
  const plain = makePlain(small ? 128 : 256);
  const place = makePlace(scene, plain, weak);
  const model = makeModel(small ? 0.6 : 1, plain, context.getContextAttributes()?.antialias === true, weak);
  scene.add(model.group);
  let pace = startPace(innerWidth, weak);
  model.setLayers(pace.layers);

  /* Dust in the air, and the sand that flies when it digs. */
  function cloud(count: number, size: number, color: string, map: CanvasTexture, opacity: number) {
    const at = new Float32Array(count * 3).fill(99);
    const attribute = new BufferAttribute(at, 3);
    const points = new Points(new BufferGeometry().setAttribute('position', attribute), new PointsMaterial({ size, color, map, transparent: true, opacity, depthWrite: false }));
    points.frustumCulled = false;
    scene.add(points);
    return { count, points, set(i: number, x: number, y: number, z: number) { at.set([x, y, z], i * 3); attribute.needsUpdate = true; } };
  }
  const dot = softDot();
  const dust = cloud(90, 0.05, '#ffd9a8', dot, 0.45);
  const mote = Array.from({ length: dust.count }, () => ({ x: any(-11, 11), y: any(GROUND + 0.3, 4), z: any(-8, 6) }));
  const sand = cloud(240, 0.42, '#c8754a', dot, 0.95);
  const grains = Array.from({ length: sand.count }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  let nextGrain = 0;

  /* What the wombat is doing, and what it is on its way to. */
  let part: Part | null = null;
  let hold: Hold = { ...REST };
  let goal: Hold = { ...REST };
  let doing: Part | null = null;
  /** For how many seconds more it does that, counted in pictures: on a slow device nothing is over before it could be seen. */
  let lasts = 0;
  let dim = 0;
  let spun = { turn: 0, tilt: 0 };
  let spunAt = -1e9;
  let idle = 0;
  let clock = 0;
  let fixed: View | null = null;
  let eye: { turn: number; tilt: number; far: number; x: number; y: number; z: number; right: number; down: number } | null = null;
  const seen = new Map(PARTS.map((p) => [p, { x: 0, y: 0, shown: false }]));

  let [width, height] = [1, 1];
  let words: Covered = { right: 0, top: 1, bottom: 0 };
  let resized = true;
  function fit(): void {
    resized = false;
    words = covered();
    [width, height] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, pace.sharp));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    canvas.dataset.layers = String(pace.layers);
  }

  /** Where the camera should be. */
  function aim(): NonNullable<typeof eye> {
    if (fixed) { const [turn, tilt, far, x, y, z] = fixed; return { turn, tilt, far, x, y, z, right: 0, down: 0 }; }
    const stacked = STACKED.matches;
    /** The share of the width that is left for the wombat. */
    const free = 1 - words.right;
    if (part) {
      const look = LOOKS[part];
      const at = model.spotOf(part);
      return {
        turn: look.turn + spun.turn, tilt: clamp(look.tilt + spun.tilt, -0.1, 1.3), far: look.far * Math.max(1, stacked ? (0.95 * height) / width : (1.15 * height) / (width * free)),
        x: look.middle ? 0 : at.x * 0.9, y: at.y * 0.8, z: look.middle ? 0 : at.z * 0.6, right: stacked ? 0 : -words.right / 2, down: stacked ? 0.47 - words.top / 2 : 0,
      };
    }
    const edge = EDGE_PX / width;
    /** Far enough away for the whole animal to fit beside the words, or across an upright screen. */
    const far = Math.max(17.5, ((stacked ? 11.6 : 11.2 / (free - edge)) * height) / (SEEN * width));
    return { turn: 0.5 + spun.turn + Math.sin(idle * 0.35) * 0.14, tilt: clamp(0.16 + spun.tilt, -0.1, 1.3), far, x: 0.4, y: -0.2, z: 0, right: stacked ? 0 : (edge - words.right) / 2, down: stacked ? 0.5 - (words.bottom + (height < 600 ? FLOOR - 0.06 : FLOOR)) / 2 : 0 };
  }

  /** Each scrape of a front foot throws sand out behind it. */
  function throwSand(dt: number): void {
    nextGrain -= dt;
    for (const { at, on } of model.digging()) {
      if (!on || nextGrain > 0 || dt === 0) continue;
      for (const g of grains.filter((one) => one.life <= 0).slice(0, 9)) Object.assign(g, { life: 1.1, x: at.x + any(-0.2, 0.2), y: at.y, z: at.z + any(-0.25, 0.25), vx: any(-7, -2.5), vy: any(2, 5.6), vz: any(-1, 1) });
    }
    if (nextGrain <= 0) nextGrain = 0.03;
    for (const [i, g] of grains.entries()) {
      g.life -= dt;
      g.vy -= 11 * dt;
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      if (g.life > 0 && g.y > GROUND) sand.set(i, g.x, g.y, g.z); else { g.life = 0; sand.set(i, 99, 99, 99); }
    }
  }

  function draw(dt: number): void {
    // A canvas is wiped when its size changes, so that is only done right before drawing on it.
    if (resized) fit();
    const flow = calm ? 0 : dt;
    /** How far to move towards a goal in this picture. Nothing glides for someone who asked for less motion. */
    const step = (speed: number) => (calm || fixed ? 1 : 1 - Math.exp(-dt * speed));
    clock += flow;
    if (lasts > 0 && (lasts -= dt) <= 0) rest();
    if (!part) idle += flow;
    for (const k of Object.keys(goal) as (keyof Hold)[]) { hold[k] += (goal[k] - hold[k]) * step(4); if (Math.abs(hold[k] - goal[k]) < 0.004) hold[k] = goal[k]; }
    dim += ((part ? 1 : 0) - dim) * step(3);
    model.pose(clock, flow, hold);
    // The pattern of the ground repeats, so the number never has to grow large.
    plain.uGone.value = (plain.uGone.value + speed(hold) * flow) % AROUND;
    if (part) model.light(model.spotOf(part), LOOKS[part].size, dim); else model.light(new Vector3(), 2, dim);

    const to = aim();
    const near = step(performance.now() - spunAt < 200 ? 14 : 2.6);
    if (!eye) eye = to; else for (const k of Object.keys(to) as (keyof typeof to)[]) eye[k] += (to[k] - eye[k]) * near;
    const flat = Math.cos(eye.tilt) * eye.far;
    // It never goes under the floor.
    camera.position.set(eye.x + Math.sin(eye.turn) * flat, Math.max(LOWEST, eye.y + Math.sin(eye.tilt) * eye.far), eye.z + Math.cos(eye.turn) * flat);
    camera.lookAt(eye.x, eye.y, eye.z);
    camera.setViewOffset(width, height, eye.right * width, eye.down * height, width, height);
    camera.updateMatrixWorld();
    lamp.position.copy(camera.position);
    fog.near = eye.far * 0.95;
    fog.far = eye.far * 1.15 + 52;
    place.follow(camera.position);
    place.shade(fixed || STACKED.matches || part ? 0 : words.right, !fixed && STACKED.matches && !part ? words.bottom : 0);

    const wind = 0.25 + speed(hold);
    for (const [i, m] of mote.entries()) { m.x = m.x < -11 ? 11 : m.x - flow * wind; dust.set(i, m.x, m.y + Math.sin(clock * 0.6 + i) * 0.12, m.z); }
    throwSand(flow);

    const side = camera.position.z < 0 ? -1 : 1;
    for (const p of PARTS) {
      const twin = TWINS.has(p) ? side : 1;
      const at = model.spotOf(p, twin);
      const faces = new Vector3(...LOOKS[p].faces);
      faces.z *= twin;
      const shown = faces.normalize().dot(camera.position.clone().sub(at).normalize()) > -0.1;
      at.project(camera);
      seen.set(p, { x: ((at.x + 1) / 2) * width, y: ((1 - at.y) / 2) * height, shown });
    }
    renderer.render(scene, camera);
    canvas.dataset.frames = String(Number(canvas.dataset.frames ?? 0) + 1);
    canvas.dataset.turn = eye.turn.toFixed(2);
    canvas.dataset.doing = doing ?? '';
    canvas.dataset.gone = plain.uGone.value.toFixed(2);
    api.onFrame();
  }

  /* One picture after another while the wombat can be seen. For less motion, one picture whenever something changed. */
  let running = 0;
  let before = 0;
  let visible = false;
  let took = 0;
  let pictures = 0;
  function frame(now: number): void {
    const gap = now - before;
    if (weak && !calm && gap < WEAK_MS) { running = requestAnimationFrame(frame); return; }
    before = now;
    running = 0;
    draw(Math.min(0.1, gap / 1000));
    if (calm) return;
    running = requestAnimationFrame(frame);
    // The first pictures are slow on every device.
    if (gap > 500 || Number(canvas.dataset.frames) < 10) return;
    took += gap;
    pictures++;
    if (took < 1000) return;
    const easier = took / pictures > SLOW_MS ? slower(pace) : null;
    if (easier) { pace = easier; model.setLayers(pace.layers); resized = true; }
    took = pictures = 0;
  }
  function wake(): void {
    const run = visible && !document.hidden;
    if (run && !running) { before = performance.now(); running = requestAnimationFrame(frame); }
    if (!run && running) { cancelAnimationFrame(running); running = 0; }
  }
  const watch = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; wake(); });
  const measure = new ResizeObserver(() => { resized = true; wake(); });
  document.addEventListener('visibilitychange', wake);
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  function rest(): void {
    lasts = 0;
    doing = null;
    goal = { ...REST };
  }
  const goOn = (seconds: number) => { if (!calm) lasts = seconds; };

  const api = {
    onFrame: () => {},
    look(to: Part | null) {
      rest();
      part = to;
      words = covered();
      spun = { turn: 0, tilt: 0 };
      // Whatever turns were spun, go the short way round.
      if (eye) eye.turn -= Math.round((eye.turn - aim().turn) / WHOLE_TURN) * WHOLE_TURN;
      wake();
    },
    act(what: Part) {
      const again = doing === what;
      rest();
      // With nothing moving, a second press puts the wombat back as it was.
      if (calm && again) { wake(); return; }
      doing = what;
      if (what === 'nose') { goal.sniff = 1; goOn(4); }
      if (what === 'ears') { goal.listen = 1; goOn(4.5); }
      if (what === 'claws') { goal.dig = 1; goOn(4.5); }
      if (what === 'legs') { goal.run = 1; goOn(4.5); }
      if (what === 'behind') { goal.walk = 1; goOn(6); }
      wake();
    },
    dotAt: (which: Part) => seen.get(which)!,
    spin(turn: number, tilt: number) {
      spun = { turn: spun.turn + turn, tilt: clamp(spun.tilt + tilt, -1.1, 1.1) };
      spunAt = performance.now();
      wake();
    },
    pose(view: View) {
      fixed = view;
      wake();
    },
    stop() {
      watch.disconnect();
      measure.disconnect();
      document.removeEventListener('visibilitychange', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      cancelAnimationFrame(running);
      visible = false;
      renderer.dispose();
    },
  };
  watch.observe(canvas);
  measure.observe(canvas);
  return api;
}
