import {
  BackSide, BufferAttribute, CircleGeometry, Color, CylinderGeometry, DoubleSide, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND } from './body.ts';
import { blotches, clamp, mix, rise } from './curve.ts';
import { AROUND, GOES_BY, matter, onPlain, TILE, type Matter, type Plain } from './light.ts';
import { tint } from './sheets.ts';

/** The colour of the air far away. */
export const FAR = '#a2634f';

/** The same numbers every time, so the plain in the still picture is the plain in 3D. */
function dice(seed: number): (low: number, high: number) => number {
  let n = seed;
  return (low, high) => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return low + (((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (high - low);
  };
}
/** Colours as they show on the screen: nothing is done to them after this. */
const shown = (hex: string) => { const n = parseInt(hex.slice(1), 16); return new Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const GRAIN = `float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }`;

export interface Place {
  /** Keeps the sky round the camera. */
  follow(eye: Vector3): void;
  /** Darkens the side or the top that words lie on, in shares of the screen. */
  shade(right: number, top: number): void;
}

/** The mound of red earth that a wombat digs out. A ramp leads down through it to the mouth of the burrow. */
const BURROW = { x: -8.2, z: -9.2, wide: 5.4, high: 2.7, mouth: 0.95, back: 1.5 };
/** The ground is flat where the wombat stands. Behind it rises the mound. */
export function heightAt(x: number, z: number): number {
  const far = rise(4, 14, Math.hypot(x * 0.6, z));
  const [dx, dz] = [x - BURROW.x, z - BURROW.z];
  const ramp = Math.exp(-((dx / 1.45) ** 4)) * rise(BURROW.back - 0.5, BURROW.back + 0.5, dz);
  const mound = Math.exp(-((dx / BURROW.wide) ** 2) - (dz / 3.6) ** 2) * BURROW.high;
  return GROUND + (blotches(x * 0.17 + 40, 0.5, z * 0.17 + 40) - 0.5) * 0.7 * far * (1 - ramp) + mound * (1 - ramp) - 0.3 * ramp * (1 - rise(3, 7, dz));
}

/** Everything round the wombat: the evening sky, the red ground, the grass, the trees and a burrow. */
export function makePlace(scene: Scene, plain: Plain, weak: boolean): Place {
  /* The sky a little after sunset, with the first stars. */
  const sky = new Mesh(new SphereGeometry(90, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uLow: { value: shown('#f0a06a') }, uGlow: { value: shown('#c4697a') }, uMiddle: { value: shown('#5a4580') }, uHigh: { value: shown('#1f1f4a') }, uAway: { value: shown('#7d5a86') } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vWay; uniform vec3 uLow, uGlow, uMiddle, uHigh, uAway; ${GRAIN}
      void main() {
        vec3 way = normalize(vWay);
        // It is brightest where the sun went down, behind the wombat.
        float sun = smoothstep(-.6, 1., dot(normalize(way.xz + 1e-5), normalize(vec2(.35, -1.))));
        vec3 low = mix(uAway, uLow, sun);
        vec3 c = mix(low, mix(uAway, uGlow, sun), smoothstep(-.01, .13, way.y));
        c = mix(c, uMiddle, smoothstep(.07, .32, way.y));
        c = mix(c, uHigh, smoothstep(.24, .72, way.y));
        vec2 cell = vec2(atan(way.z, way.x) * 46., way.y * 58.);
        vec2 id = floor(cell);
        float star = step(.955, fract(sin(dot(id, vec2(41.3, 289.1))) * 43758.5));
        vec2 off = fract(cell) - .5 - (vec2(fract(sin(dot(id, vec2(12.9, 78.2))) * 437.5), fract(sin(dot(id, vec2(39.3, 11.1))) * 437.5)) - .5) * .6;
        c += star * (1. - smoothstep(.02, .085, length(off))) * smoothstep(.2, .5, way.y) * .85;
        gl_FragColor = vec4(c + grain(gl_FragCoord.xy) / 200., 1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  /* The ground: red earth, paler where feet have trodden, with sand from the burrow. */
  const earth = new PlaneGeometry(170, 130, weak ? 150 : 230, weak ? 120 : 190).rotateX(-Math.PI / 2);
  const place = earth.getAttribute('position');
  const paint = new Float32Array(place.count * 3);
  const [dark, light, fresh, c] = [new Color('#5c3126'), new Color('#935439'), new Color('#ad6540'), new Color()];
  for (let i = 0; i < place.count; i++) {
    // More points near the middle, where the wombat stands.
    const [u, v] = [place.getX(i) / 85, place.getZ(i) / 65];
    const [x, z] = [85 * Math.sign(u) * Math.abs(u) ** 1.7, 65 * Math.sign(v) * Math.abs(v) ** 1.7];
    place.setXYZ(i, x, heightAt(x, z), z);
    c.copy(dark).lerp(light, clamp((blotches(x * 0.32, 9, z * 0.32) - 0.25) * 1.7));
    c.lerp(fresh, 0.8 * Math.exp(-(((x - BURROW.x) / BURROW.wide) ** 2) - ((z - BURROW.z - 1.5) / 4.4) ** 2)).toArray(paint, i * 3);
  }
  earth.setAttribute('color', new BufferAttribute(paint, 3));
  earth.computeVertexNormals();
  const floor = new Mesh(earth, onPlain(matter(weak, { vertexColors: true, roughness: 1 }), plain, {
    paint: `vec2 on = vec2(vAt.x + uGone, vAt.z);
      float sand = texture2D(uGrit, on / ${TILE.toFixed(1)}).r * .6 + texture2D(uGrit, on.yx / ${(TILE / 4).toFixed(1)}).r * .4;
      diffuseColor.rgb *= .56 + .88 * sand;`,
  }));
  scene.add(floor);

  /* The burrow's mouth: a dark opening at the end of the ramp, under a lip of earth. */
  const arch = new TorusGeometry(BURROW.mouth, 0.5, 16, 44, Math.PI);
  const lump = arch.getAttribute('position');
  for (let i = 0; i < lump.count; i++) {
    const v = new Vector3().fromBufferAttribute(lump, i);
    const k = 0.92 + 0.2 * blotches(v.x * 1.3 + 4, v.y * 1.3, v.z * 1.3);
    lump.setXYZ(i, v.x * k * 1.35, v.y * k * 1.05, v.z * 2);
  }
  arch.computeVertexNormals();
  const lip = new Mesh(arch, onPlain(matter(weak, { color: '#a35c3c', roughness: 1 }), plain, { paint: 'diffuseColor.rgb *= (.56 + .88 * texture2D(uGrit, vAt.xy / 6.).r) * mix(.5, 1., smoothstep(-1.9, -.2, vAt.y));' }));
  const hole = new Mesh(new SphereGeometry(1, 28, 20).scale(BURROW.mouth * 1.5, BURROW.mouth * 1.25, 0.4), new MeshBasicMaterial({ color: '#0d0507' }));
  const at = new Vector3(BURROW.x, GROUND - 0.15, BURROW.z + BURROW.back + 0.35);
  lip.position.copy(at);
  hole.position.copy(at);
  scene.add(hole, lip);

  const many = (count: number, geometry: BufferGeometry, material: Matter, set: (one: Object3D, colour: Color, i: number) => void) => {
    const mesh = new InstancedMesh(geometry, material, count);
    const [one, colour] = [new Object3D(), new Color()];
    for (let i = 0; i < count; i++) { set(one, colour, i); one.updateMatrix(); mesh.setMatrixAt(i, one.matrix); mesh.setColorAt(i, colour); }
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  /** Things on the ground go by with it. At its far ends they grow out of it, so nothing jumps into view. */
  const goBy = (more = '') => `${GOES_BY}
    transformed *= smoothstep(${(AROUND / 2).toFixed(1)}, ${(AROUND / 2 - 4).toFixed(1)}, abs(slid));
    ${more}
    transformed += (transpose(mat3(instanceMatrix)) * vec3(there, 0., 0.)) / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));`;
  const half = AROUND / 2;

  /* Dry grass in tufts: every tuft is a few bent blades. */
  const blades: BufferGeometry[] = [];
  const cut = dice(5);
  for (let k = 0; k < 9; k++) {
    const blade = new PlaneGeometry(0.045, 1, 1, 5).translate(0, 0.5, 0);
    const [lean, way, tall] = [cut(0.12, 0.62), (k / 9) * Math.PI * 2 + cut(-0.3, 0.3), cut(0.6, 1)];
    const b = blade.getAttribute('position');
    const shades = new Float32Array(b.count * 3);
    for (let i = 0; i < b.count; i++) {
      const [x, y] = [b.getX(i) * (1 - 0.85 * b.getY(i) ** 2), b.getY(i)];
      const out = lean * y ** 1.8 + 0.06;
      b.setXYZ(i, Math.cos(way) * out - Math.sin(way) * x, y * tall * (1 - 0.2 * lean), Math.sin(way) * out + Math.cos(way) * x);
      shades.fill(mix(0.42, 1.2, y), i * 3, i * 3 + 3);
    }
    blade.setAttribute('color', new BufferAttribute(shades, 3));
    blade.computeVertexNormals();
    blades.push(blade);
  }
  const tuft = mergeGeometries(blades)!;
  const grow = dice(21);
  const DRY = ['#c9a45c', '#b08a4a', '#d6b673', '#97793f'];
  many(weak ? 130 : 330, tuft, onPlain(matter(weak, { vertexColors: true, roughness: 0.9, side: DoubleSide }), plain, {
    // They all lean with the same wind.
    move: goBy('transformed.x += position.y * position.y * (.05 * sin(uTime * 1.1 + instanceMatrix[3].x * .5 + instanceMatrix[3].z * .3) - .05);'),
  }), (one, colour, i) => {
    // Never where the wombat walks, in front of its face or in the burrow's mouth. It grows in patches.
    let [x, z] = [0, 0];
    for (let tries = 0; tries < 12; tries++) {
      [x, z] = [grow(-half, half), i % 9 === 0 ? grow(3.4, 6.5) : -grow(2.9, 30)];
      if (blotches(x * 0.3, 5, z * 0.3) > 0.5 && (Math.abs(x - BURROW.x) > 2.4 || Math.abs(z - BURROW.z - 3) > 5)) break;
    }
    const size = grow(0.55, 1.25) * (z > 0 ? 0.62 : 1);
    one.position.set(x, heightAt(x, z) - 0.05, z);
    one.rotation.set(0, grow(0, 6.3), 0);
    one.scale.set(size * 1.1, size, size * 1.1);
    colour.set(DRY[i % 4]!).multiplyScalar(grow(0.75, 1.1));
  });

  /* Small stones and clods of earth. */
  const roll = dice(3);
  const clod = new IcosahedronGeometry(1, 1);
  const knobs = clod.getAttribute('position');
  for (let i = 0; i < knobs.count; i++) { const k = 0.78 + 0.44 * blotches(knobs.getX(i) * 1.7 + 3, knobs.getY(i) * 1.7, knobs.getZ(i) * 1.7); knobs.setXYZ(i, knobs.getX(i) * k, knobs.getY(i) * k, knobs.getZ(i) * k); }
  clod.computeVertexNormals();
  many(weak ? 110 : 300, tint(clod, [1, 1, 1]), onPlain(matter(weak, { vertexColors: true, roughness: 1 }), plain, { move: goBy() }), (one, colour, i) => {
    let [x, z] = [roll(-half, half), roll(-16, 6)];
    if (Math.abs(z) < 2 && Math.abs(x) < 7) z += z < 0 ? -2.6 : 2.6;
    const size = roll(0.03, 0.12) * (i % 23 === 0 ? 2.4 : 1);
    one.position.set(x, heightAt(x, z) + size * 0.25, z);
    one.rotation.set(roll(0, 6), roll(0, 6), 0);
    one.scale.set(size * roll(0.9, 1.5), size * 0.75, size);
    colour.set(['#8a4a30', '#a86546', '#71402e', '#b98767'][i % 4]!).multiplyScalar(roll(0.7, 1.15));
  });

  /* Trees far away, dark against the sky. */
  const leafy = dice(33);
  /** A loose bunch of long leaves that hang down, as on a gum tree. */
  const bunch = (x: number, y: number, z: number, size: number): BufferGeometry[] => Array.from({ length: Math.round(size * (weak ? 26 : 62)) }, () => {
    const [way, up, out] = [leafy(0, 6.3), leafy(-1, 1), size * leafy(0.15, 1) ** 0.6];
    const round = Math.sqrt(1 - up * up);
    return new CircleGeometry(1, 4).scale(leafy(0.05, 0.085), leafy(0.17, 0.3), 1).rotateZ(leafy(-0.9, 0.9)).rotateY(leafy(0, 6.3))
      .translate(x + Math.cos(way) * round * out, y + up * out * 0.75, z + Math.sin(way) * round * out);
  });
  const branch = (x0: number, y0: number, x1: number, y1: number, thick: number) => {
    const [dx, dy] = [x1 - x0, y1 - y0];
    return new CylinderGeometry(thick * 0.6, thick, Math.hypot(dx, dy), 7).rotateZ(-Math.atan2(dx, dy)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  };
  // A gum tree: a tall trunk that leans a little, and leaves in loose bunches high up.
  const tree = mergeGeometries([
    branch(0, -0.2, 0.12, 2.3, 0.17), branch(0.12, 2.25, -0.1, 4.1, 0.12), branch(-0.1, 4, 0.15, 5.6, 0.08), branch(0.08, 2.5, 0.95, 4.1, 0.075), branch(0, 3.3, -0.85, 4.5, 0.065), branch(0.9, 4, 1.1, 5, 0.045),
    ...bunch(1.1, 4.5, 0.1, 0.62), ...bunch(1.45, 4.95, -0.1, 0.46), ...bunch(0.75, 5.1, 0.3, 0.5), ...bunch(-0.95, 4.75, 0, 0.6), ...bunch(-1.25, 5.2, 0.2, 0.42), ...bunch(-0.5, 5.4, -0.2, 0.56), ...bunch(0.15, 5.95, 0, 0.66), ...bunch(0.55, 6.35, 0.1, 0.42), ...bunch(-0.2, 6.5, 0.1, 0.4), ...bunch(0.95, 5.65, -0.3, 0.42),
  ])!;
  tree.computeVertexNormals();
  const plant = dice(12);
  many(weak ? 26 : 46, tint(tree, [1, 1, 1]), onPlain(matter(weak, { vertexColors: true, roughness: 1, side: DoubleSide }), plain, {
    // On an upright screen the camera stands farther back than the first trees. None may come between it and the wombat.
    move: 'if (dot(instanceMatrix[3].xz, cameraPosition.xz) > 0.) transformed *= 0.;',
  }), (one, colour, i) => {
    const [way, far] = [(i / 46) * Math.PI * 2 * 3.01, plant(30, 52)];
    const size = plant(0.75, 1.35);
    const [x, z] = [Math.sin(way) * far, Math.cos(way) * far];
    one.position.set(x, heightAt(x, z) - 0.2, z);
    one.rotation.set(0, plant(0, 6.3), 0);
    one.scale.set(size * plant(0.9, 1.2), size, size);
    colour.set('#3c3532').multiplyScalar(plant(0.7, 1.1));
  });

  /* A shade for the words to lie on. One sheet in front of everything. */
  const shade = { uRight: { value: 0 }, uTop: { value: 0 } };
  const veil = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { ...shade, uDeep: { value: shown('#21143a') } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vAt; uniform vec3 uDeep; uniform float uRight, uTop; ${GRAIN}
      void main() {
        float dark = .76 * (1. - smoothstep(uRight * .5, uRight * 1.4 + .001, vAt.x)) * step(.001, uRight);
        dark = max(dark, .68 * smoothstep(1. - uTop * 1.3 - .001, 1. - uTop * .72, vAt.y) * step(.001, uTop));
        vec3 c = uDeep * dark + grain(gl_FragCoord.xy) / 200.;
        gl_FragColor = vec4(max(c, 0.), dark);
      }`,
  }));
  veil.frustumCulled = false;
  veil.renderOrder = 10;
  scene.add(veil);

  return {
    follow(eye) { sky.position.copy(eye); },
    shade(right, top) { shade.uRight.value = right; shade.uTop.value = top; },
  };
}
