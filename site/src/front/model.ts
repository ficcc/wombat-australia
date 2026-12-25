import { type BufferGeometry, CylinderGeometry, DoubleSide, FrontSide, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Part } from '../../../content/schema.ts';
import { ANKLE, BACK, EAR, EAR_LONG, earAt, EYE, FRONT, furAt, GROUND, limbAt, nearFace, NECK, NOSTRIL, onSide, pawAt, rowAt, skin, toeAt, type Limb, type Paw, type Spot, type Vec3 } from './body.ts';
import { blotches, clamp, mix, rise, scatter3 } from './curve.ts';
import { digPace, footOf, pace, type Hold } from './gait.ts';
import { matter, type Matter, type Plain } from './light.ts';
import { shellsShown, type Pace } from './pace.ts';
import { ball, blend, horn, rgb, sheet, tint } from './sheets.ts';

export interface Model {
  group: Group;
  pose(time: number, dt: number, hold: Hold): void;
  /** Where a part is now, on its right side (1) or its left side (-1). */
  spotOf(part: Part, side?: 1 | -1): Vector3;
  /** The front feet, and whether each is scraping the ground now. */
  digging(): { at: Vector3; on: boolean }[];
  /** Dims everything but a ball around a spot. `dim` is 0 to 1. */
  light(spot: Vector3, size: number, dim: number): void;
  /** Fewer layers of fur are quicker to draw. */
  setLayers(layers: Pace['layers']): void;
}

const GREY = rgb('#6b6766');
const DARK = rgb('#39363a');
const SOFT = rgb('#8c857f');
const PALE = rgb('#aca298');
const PATCH = rgb('#2f2828');
const NOSE = rgb('#7d6f6b');
const INSIDE = rgb('#b39a94');
const SOLE = rgb('#4a3f3c');
const CLAW = rgb('#8d8072');
const CLAW_ROOT = rgb('#3b3230');
const LIP = rgb('#2a2120');
const NIGHT = rgb('#07060a');

/** Hairs along the body, and round it. */
const HAIRS = [230, 400] as const;

/** Its behind goes from side to side and its back up and down. Its head turns at the neck. */
const MOVES = `uniform vec2 uHead; uniform vec3 uSway;
float behind(float x) { float w = 1. - smoothstep(-4.4, 1.6, x); return w * w; }
mat3 neck(float x) {
  float w = smoothstep(${NECK.from.toFixed(3)}, ${NECK.to.toFixed(3)}, x);
  float a = uHead.x * w, b = uHead.y * w;
  float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
  return mat3(ca, 0., -sa, 0., 1., 0., sa, 0., ca) * mat3(cb, sb, 0., -sb, cb, 0., 0., 0., 1.);
}`;
const VERTEX = `varying vec3 vAt;
${MOVES}
#ifdef FUR
  attribute float aLong; uniform float uHigh; varying vec2 vHair;
#endif`;
const NORMAL = `#include <beginnormal_vertex>
#ifdef BODY
  objectNormal = neck(position.x) * objectNormal;
#endif`;
const PLACE = `#include <begin_vertex>
#ifdef FUR
  // Each layer lies a little further out than the last, and further back and down, so the hairs lean the way they grow.
  vHair = uv * vec2(${HAIRS.map((n) => n.toFixed(1)).join(', ')});
  transformed += normal * uHigh * aLong;
  #ifdef BODY
    transformed -= uHigh * uHigh * aLong * vec3(1.35, .4, 0.);
  #else
    transformed.y -= uHigh * uHigh * aLong * 1.1;
  #endif
#endif
#ifdef BODY
  vec3 pivot = vec3(${NECK.pivot.map((n) => n.toFixed(3)).join(', ')});
  transformed = pivot + neck(position.x) * (transformed - pivot);
  transformed.yz += behind(position.x) * uSway.xy;
  transformed.y += uSway.z;
#endif
vAt = (modelMatrix * vec4(transformed, 1.)).xyz;`;
const FRAGMENT = `varying vec3 vAt; uniform vec3 uSpot; uniform float uSize, uDim;
#ifdef FUR
  varying vec2 vHair; uniform float uHigh, uRoot;
  float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1., 1.)), f.x), f.y);
  }
#endif`;
const PAINT = `#include <color_fragment>
#ifdef FUR
  vec2 at = vHair; at.y += sin(vHair.x * .17) * 1.2;
  float tall = dice(floor(at));
  if (uHigh > 0.) {
    float off = length((fract(at) - .5) * vec2(.55, 1.));
    float thick = .62 * (1. - uHigh * .75);
    #ifdef SMOOTH
      // How many hairs one dot of the screen covers. When they are too small to see, their share of the dot is drawn instead.
      float tiny = max(length(dFdx(at)), length(dFdy(at)));
      float hair = step(uHigh * .95, tall) * (1. - smoothstep(thick - tiny * .5, thick + tiny * .5, off));
      diffuseColor.a = mix(hair, pow(1. - uHigh * .95, 1.5) * min(1., 5.7 * thick * thick), smoothstep(.8, 1.8, tiny));
      if (diffuseColor.a < .04) discard;
    #else
      if (tall < uHigh * .95 || off > thick) discard;
    #endif
  }
  float tuft = soft(at / vec2(13., 7.)) * .55 + soft(at / vec2(34., 19.) + 7.) * .45;
  float fine = 1.;
  #ifdef BODY
    // At the tip of its nose all the hairs would meet in one point.
    fine = smoothstep(5., 14., vHair.x);
  #endif
  diffuseColor.rgb *= mix(uRoot, 1.3, uHigh) * mix(1.25, (.7 + .6 * tuft) * (.84 + .32 * tall), fine);
#endif
// Less of the sky reaches the places near the ground.
diffuseColor.rgb *= mix(.5, 1., smoothstep(${GROUND.toFixed(2)}, .3, vAt.y));
diffuseColor.rgb *= mix(1., mix(.42, 1.12, 1. - smoothstep(uSize * .55, uSize, distance(vAt, uSpot))), uDim);`;
/** The last light of the day comes through the tips of the hairs at the edge of the body. */
const EDGE = `#ifdef FUR
  outgoingLight += diffuseColor.rgb * vec3(1., .72, .5) * pow(1. - saturate(dot(normalize(vNormal), normalize(vViewPosition))), 3.) * uHigh * 1.1;
#endif
#include <opaque_fragment>`;

/** Its hairs are as far apart as those of the body, however the points of a sheet lie. */
function hairs(g: BufferGeometry, along: (t: number) => number, round: number): BufferGeometry {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, along(uv.getX(i)), uv.getY(i) * round);
  return g;
}

/** Head and body in one. The seam is under the belly. */
const furry = (rows: number, columns: number) => hairs(sheet(rows, columns, (t, v) => {
  const s = rowAt(t);
  const a = -Math.PI / 2 + v * Math.PI * 2;
  const p = skin(s, a);
  const up = Math.sin(a);
  const n = blotches(p[0] * 0.8, p[1] * 1.3, p[2] * 1.3);
  const { eye, nostril } = nearFace(s, a);
  let c = blend(GREY, DARK, clamp(rise(0.2, 1, up) * 0.55 + (n - 0.5) * 0.8));
  c = blend(c, SOFT, (1 - rise(-0.7, 0.1, up + (n - 0.5) * 0.5)) * 0.8);
  // Its face is paler, with a dark stripe up the middle and a dark patch over each eye.
  const face = 1 - rise(0.14, 0.23, s);
  c = blend(c, PALE, face * 0.62 * (1 - rise(0.72, 0.98, up)) * (0.6 + 0.8 * n));
  c = blend(c, PALE, 0.5 * (1 - rise(0.03, 0.08, s)));
  c = blend(c, PATCH, 0.78 * (1 - rise(0.16, 0.5, eye)));
  c = blend(c, NOSE, 0.8 * (1 - rise(0.012, 0.028, s)) * rise(-0.3, 0.1, up));
  c = blend(c, LIP, 0.7 * (1 - rise(0.05, 0.13, nostril)));
  return { p, c, long: furAt(s, a) };
}, true), rowAt, 1);

const sleeve = (limb: Limb): BufferGeometry => hairs(sheet(22, 30, (t, v) => {
  const p = limbAt(limb, t, v * Math.PI * 2);
  const n = blotches(p[0] * 1.4 + 7, p[1] * 1.4, p[2] * 1.4);
  return { p, c: blend(blend(GREY, DARK, clamp(0.25 + (n - 0.5) * 0.9)), DARK, rise(0.45, 1, t) * 0.7), long: mix(0.2, 0.08, rise(0.5, 1, t)) * rise(0.05, 0.4, t) };
}, true), (t) => (t * limb.long) / 10, 0.42);

function foot(paw: Paw): BufferGeometry[] {
  const top = hairs(sheet(18, 26, (t, v) => ({ p: pawAt(paw, t, v * Math.PI * 2), c: blend(DARK, SOLE, 0.4 + 0.4 * t), long: 0.05 }), true), (t) => (t * (paw.long + paw.back)) / 10, 0.28);
  const hard = mergeGeometries([0, 1, 2, 3, 4].flatMap((i) => {
    const { base, knuckle, tip } = toeAt(paw, i);
    return [
      ball(base, [0.24, 0.12, 0.11], SOLE), ball([mix(base[0], knuckle[0], 0.7), 0.1, mix(base[2], knuckle[2], 0.7)], [0.15, 0.1, 0.095], SOLE),
      horn([knuckle[0] - 0.08, 0.13, knuckle[2]], tip, 0.088, [0, 0.06, 0], CLAW, CLAW_ROOT),
    ].map((g) => { g.deleteAttribute('aLong'); return g; });
  }))!;
  return [top, hard];
}

/** An ear is furry outside. Inside there is bare skin. */
const EAR_ROWS = 16;
const earOutside = () => hairs(sheet(EAR_ROWS, 16, (t, v) => ({ p: earAt(t, 2 * v - 1), c: blend(GREY, DARK, 0.25 + 0.55 * t), long: 0.07 * (1 - 0.5 * t) })), (t) => (t * EAR_LONG) / 10, 0.09);
const earInside = () => sheet(EAR_ROWS, 16, (t, v) => { const w = 1 - 2 * v; return { p: earAt(t, w, 0.05), c: blend(blend(INSIDE, DARK, 0.1 + 0.6 * (1 - rise(0, 0.5, t))), SOFT, 0.6 * w ** 6) }; });

/** The thin line of its mouth, along the skin. */
function mouth(side: 1 | -1): BufferGeometry {
  const spot = (t: number): Spot => [mix(0.014, 0.088, t), mix(-0.98, -0.5, t ** 0.8)];
  return sheet(26, 6, (t, v) => {
    const [x, y, z] = onSide(spot(t), side, 0.012);
    const r = 0.022 * Math.sin(Math.PI * clamp(t * 0.93 + 0.05));
    const a = v * Math.PI * 2;
    return { p: [x, y + Math.cos(a) * r, z + Math.sin(a) * r], c: LIP };
  }, true);
}
/** The groove from its nose down to its mouth. */
const groove = (): BufferGeometry => sheet(18, 6, (t, v) => {
  const down = mix(-0.007, 0.0135, t);
  const [x, y] = skin(Math.abs(down), down < 0 ? Math.PI / 2 : -Math.PI / 2, 0.006);
  const r = 0.016 * Math.sin(Math.PI * clamp(t * 0.9 + 0.08));
  const a = v * Math.PI * 2;
  return { p: [x + Math.cos(a) * r * 0.6, y, Math.sin(a) * r], c: LIP };
}, true);
/** Fine hairs that stick out on both sides of its nose. */
function whiskers(): BufferGeometry {
  const all: BufferGeometry[] = [];
  for (const side of [1, -1] as const) {
    for (let i = 0; i < 17; i++) {
      const roll = (n: number) => scatter3(i, n, side);
      const spot: Spot = [mix(0.02, 0.07, roll(1)), mix(-0.6, 0.3, roll(2))];
      const from = new Vector3(...onSide(spot, side, -0.02));
      const out = new Vector3(...onSide(spot, side, 1)).sub(from).normalize();
      const way = out.add(new Vector3(mix(-0.75, 0.1, roll(3)), mix(-0.7, 0.05, roll(4)), 0)).normalize();
      const long = mix(0.5, 1.15, roll(5));
      const hair = tint(new CylinderGeometry(0.001, 0.0075, long, 4, 6).translate(0, long / 2, 0), roll(6) > 0.4 ? PALE : DARK);
      const at = hair.getAttribute('position');
      // It hangs a little at its end.
      const turned = new Vector3();
      const up = new Vector3(0, 1, 0);
      const across = new Vector3().crossVectors(up, way).normalize();
      const angle = Math.acos(clamp(way.y, -1, 1));
      for (let k = 0; k < at.count; k++) {
        const far = at.getY(k) / long;
        turned.fromBufferAttribute(at, k).applyAxisAngle(across, angle).add(from);
        at.setXYZ(k, turned.x, turned.y - far * far * long * 0.28, turned.z);
      }
      all.push(hair);
    }
  }
  return mergeGeometries(all)!;
}

export function makeModel(detail: 1 | 0.6, plain: Plain, smooth: boolean, weak: boolean): Model {
  const shared = { ...plain, uHead: { value: { x: 0, y: 0 } }, uSway: { value: new Vector3() }, uSpot: { value: new Vector3() }, uSize: { value: 2 }, uDim: { value: 0 } };
  /** `high` is how far out a layer of fur is, 0 to 1. Only the body bends at the neck: legs, feet and ears are moved as a whole. */
  function material(roughness: number, { high, body = false, root = 0.42 }: { high?: number; body?: boolean; root?: number } = {}): Matter {
    const fur = high !== undefined;
    const m = matter(weak, { vertexColors: true, roughness, side: fur ? FrontSide : DoubleSide, dithering: true, alphaToCoverage: fur && smooth && high > 0 });
    const kind = `${fur ? '#define FUR\n' : ''}${fur && smooth ? '#define SMOOTH\n' : ''}${body ? '#define BODY\n' : ''}`;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uHigh: { value: high ?? 0 }, uRoot: { value: root } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${kind}${VERTEX}`).replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', PLACE);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${kind}${FRAGMENT}`).replace('#include <color_fragment>', PAINT).replace('#include <opaque_fragment>', EDGE);
    };
    m.customProgramCacheKey = () => `wombat ${kind}`;
    return m;
  }
  const group = new Group();
  const put = (to: Group, g: BufferGeometry, m: Matter): Mesh => {
    const mesh = new Mesh(g, m);
    // Its points move after three has measured it.
    mesh.frustumCulled = false;
    to.add(mesh);
    return mesh;
  };

  const made = detail === 1 ? 16 : 8;
  const body = furry(...(detail === 1 ? [230, 112] : [140, 68]) as [number, number]);
  put(group, body, material(1, { high: 0, body: true }));
  const shells = Array.from({ length: made }, (_, i) => put(group, body, material(0.85, { high: (i + 1) / made, body: true })));

  /** The legs and ears have fewer layers of fur than the body. These are the layers of the body that each stands for. */
  const every = made / 4;
  const shortFur = [0, 1, 2, 3, 4].map((i) => material(i ? 0.85 : 1, { high: i / 4, root: 0.55 }));
  const shortShells: { mesh: Mesh; layer: number }[] = [];
  const furred = (to: Group, g: BufferGeometry) => { for (const [i, m] of shortFur.entries()) { const mesh = put(to, g, m); if (i) shortShells.push({ mesh, layer: i * every }); } };

  /** Only its eyes are wet and black: anything else that shone like them would look like more eyes. */
  const wet = material(0.08);
  const dull = material(1);
  const bare = material(0.8);
  const claw = material(0.45);

  /* The head turns as one piece, and everything on it with it. */
  const head = new Group();
  const pivot = new Vector3(...NECK.pivot);
  head.position.copy(pivot);
  head.rotation.order = 'YZX';
  const face = new Group();
  face.position.copy(pivot).negate();
  head.add(face);
  group.add(head);
  put(face, whiskers(), bare);
  for (const line of [mouth(1), mouth(-1), groove()]) put(face, line, dull);

  const nostrils = ([1, -1] as const).map((side) => {
    const g = new Group();
    g.position.set(...onSide(NOSTRIL, side, 0.006));
    g.lookAt(new Vector3(...onSide(NOSTRIL, side, 1)));
    g.rotateZ(side * 0.55);
    put(g, ball([0, 0, 0], [0.13, 0.07, 0.035], NIGHT), dull);
    face.add(g);
    return g;
  });
  const lids: Group[][] = ([1, -1] as const).map((side) => {
    // An eye looks out from the side of the head. Two lids, each half a ball, turn until they meet.
    const eye = new Group();
    eye.position.set(...onSide(EYE, side, -0.02));
    eye.lookAt(new Vector3(...onSide(EYE, side, 1)).add(new Vector3(0.3, -0.1, 0)));
    put(eye, ball([0, 0, 0], [0.118, 0.118, 0.118], NIGHT), wet);
    put(eye, ball([side * 0.03, 0.045, 0.1], [0.018, 0.018, 0.012], [1, 1, 1]), wet);
    face.add(eye);
    return [1, -1].map((up) => {
      const lid = new Group();
      put(lid, tint(new SphereGeometry(0.136, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.14, up, 1), blend(PATCH, DARK, up > 0 ? 0.3 : 0.7)), bare);
      eye.add(lid);
      return lid;
    });
  });
  const ears = ([1, -1] as const).map((side) => {
    const ear = new Group();
    ear.position.set(...onSide(EAR, side, -0.26));
    furred(ear, earOutside());
    put(ear, earInside(), bare);
    face.add(ear);
    return { side, ear };
  });

  const legs = ([[FRONT, 1], [FRONT, -1], [BACK, 1], [BACK, -1]] as const).map(([limb, side]) => {
    const [own, paw] = [new Group(), new Group()];
    furred(own, sleeve(limb));
    const [top, hard] = foot(limb.foot) as [BufferGeometry, BufferGeometry];
    furred(paw, top);
    put(paw, hard, claw);
    // The toes point a little outwards.
    paw.rotation.order = 'YZX';
    group.add(own, paw);
    return { limb, side, own, paw, on: false };
  });

  const here = (to: Group, at: Vec3) => to.localToWorld(new Vector3(...at));
  const swayAt = (x: number): Vec3 => { const w = (1 - rise(-4.4, 1.6, x)) ** 2; const { x: up, y: across, z: lift } = shared.uSway.value; return [0, w * up + lift, w * across]; };
  const onSkin = (spot: Spot, side: 1 | -1) => { const p = onSide(spot, side, 0.12); const [, y, z] = swayAt(p[0]); return here(group, [p[0], p[1] + y, p[2] + z]); };
  const DOWN = new Vector3(0, -1, 0);
  let beat = 0.12;
  let scoop = 0;

  return {
    group,
    pose(time, dt, hold) {
      plain.uTime.value = time;
      beat += dt * pace(hold);
      scoop += dt * digPace * (hold.dig > 0.02 ? 1 : 0);
      const go = Math.min(1, hold.walk + hold.run);
      const round = beat * Math.PI * 2;
      const breath = Math.sin(time * 1.7);
      shared.uSway.value.set(
        go * (0.05 + 0.13 * hold.run) * Math.cos(round * (2 - hold.run)) + 0.012 * breath,
        go * mix(0.3, 0.1, hold.run) * Math.sin(round),
        go * hold.run * 0.12 * Math.sin(round + 1.2) + hold.dig * -0.06,
      );
      const sniff = hold.sniff * Math.sin(time * 9);
      // It looks about a little while it stands. When it sniffs or digs, its nose goes down.
      const yaw = (1 - hold.sniff) * (1 - hold.dig) * (1 - go * 0.7) * 0.13 * Math.sin(time * 0.43) + go * 0.05 * Math.sin(round);
      const pitch = 0.025 * breath - 0.24 * hold.sniff + 0.022 * sniff - 0.2 * hold.dig + 0.03 * hold.dig * Math.sin(scoop * Math.PI * 4) + 0.05 * hold.listen;
      shared.uHead.value.x = head.rotation.y = yaw;
      shared.uHead.value.y = head.rotation.z = pitch;
      head.position.y = pivot.y + shared.uSway.value.z;
      for (const n of nostrils) n.scale.set(1 + 0.14 * sniff, 1 + 0.4 * sniff, 1);
      // A blink every few seconds.
      const blink = clamp(1 - Math.abs(((time + 1.4) % 5.3) - 0.12) / 0.12);
      for (const pair of lids) pair.forEach((lid, i) => { lid.rotation.x = (i ? 1 : -1) * mix(i ? 0.95 : 0.78, -0.04, blink); });
      for (const { side, ear } of ears) {
        const twitch = clamp(1 - Math.abs(((time * 0.9 + side) % 4.1) - 0.2) / 0.2) * 0.22;
        const listen = hold.listen * Math.sin(time * 2.6 + (side > 0 ? 0 : 1.9));
        ear.rotation.set(side * (0.34 - 0.08 * hold.listen), -side * (0.62 + twitch) + 0.6 * listen, -0.12 - 0.3 * hold.run + 0.1 * hold.listen);
      }
      for (const [i, leg] of legs.entries()) {
        const { limb, side, own, paw } = leg;
        const [x, y, z] = limb.hip;
        const [, up, across] = swayAt(x);
        const step = footOf(i, beat, scoop, hold);
        leg.on = step.on && hold.dig > 0.4;
        own.position.set(x, y + up, side * z + across);
        paw.position.set(x + step.x, GROUND + step.y, side * z);
        paw.rotation.set(0, -side * 0.16, -step.y * 0.75);
        const way = new Vector3(x + step.x + 0.1, GROUND + ANKLE + step.y, side * z).sub(own.position);
        own.scale.y = way.length() / limb.long;
        own.quaternion.setFromUnitVectors(DOWN, way.normalize());
      }
      group.updateMatrixWorld(true);
    },
    spotOf(part, side = 1) {
      const i = side > 0 ? 0 : 1;
      if (part === 'nose') return here(face, [skin(0.004, Math.PI / 2)[0] + 0.05, -0.42, 0]);
      if (part === 'ears') return here(ears[i]!.ear, [0, EAR_LONG * 0.55, 0]);
      if (part === 'claws') return here(legs[i]!.paw, [limbTip(FRONT.foot), 0.12, 0]);
      if (part === 'legs') return here(legs[2 + i]!.own, [0, -BACK.long * 0.42, side * 0.75]);
      return onSkin(part === 'fur' ? [0.52, 1.25] : [0.965, 1.0], part === 'fur' ? 1 : side);
    },
    digging: () => legs.slice(0, 2).map(({ paw, on }) => ({ at: paw.localToWorld(new Vector3(0.3, 0.05, 0)), on })),
    light(spot, size, dim) {
      shared.uSpot.value.copy(spot);
      shared.uSize.value = size;
      shared.uDim.value = dim;
    },
    setLayers(layers) {
      const shown = new Set(shellsShown(made, layers));
      shells.forEach((shell, i) => { shell.visible = shown.has(i + 1); });
      for (const { mesh, layer } of shortShells) mesh.visible = shown.has(layer);
    },
  };
}
const limbTip = ({ long, toe }: Paw): number => long + toe;
