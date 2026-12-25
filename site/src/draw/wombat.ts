import { clamp, mix } from './canvas.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export interface Tone { fur: string; back: string; belly: string; muzzle: string; dark: string; ear: string; eye: string }
/** By the light of the moon and a red horizon. */
export const NIGHT: Tone = { fur: '#8b7c79', back: '#b3a29b', belly: '#54454b', muzzle: '#b8a69c', dark: '#3a2c32', ear: '#a78a86', eye: '#130b0e' };
/** In the light that a night camera makes for itself. */
export const CAMERA: Tone = { fur: '#8d9890', back: '#c3cfc6', belly: '#4d5750', muzzle: '#bcc8bf', dark: '#2e3632', ear: '#a3afa6', eye: '#0b0f0d' };

export interface Pose {
  /** Under the middle of the body, on the ground. */
  x: number; y: number;
  /** From behind to nose. */
  long: number;
  /** 1 looks to the right, -1 to the left. */
  face?: number;
  /** How far the walk has gone, in steps, and how much of a walk it is: 0 stands still. */
  step?: number; walk?: number;
  /** 0 looks ahead, 1 has its nose on the ground, -0.4 looks up. */
  nose?: number;
  tone?: Tone;
  collar?: boolean;
  /** How full the pouch is, 0 to 1. */
  pouch?: number;
  /** A small one has a bigger head for its size. */
  young?: boolean;
  shut?: boolean;
  /** Eyes that send a camera's light back. */
  shine?: boolean;
  tilt?: number;
}

/** A northern hairy-nosed wombat from the side. In its own numbers it is 100 long, and the ground is 0. */
export function drawWombat(g: Ctx, { x, y, long, face = 1, step = 0, walk = 0, nose = 0, tone = NIGHT, collar, pouch = 0, young, shut, shine, tilt = 0 }: Pose): void {
  const fine = long > 70;
  /** Whoever fades in does so as a whole. */
  const there = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale((long / 100) * face, long / 100);
  const bob = Math.sin(step * TAU * 2) * 1.1 * walk;

  const leg = (hip: number, wide: number, phase: number, colour: string | CanvasGradient) => {
    const swing = Math.sin(step * TAU + phase) * 8 * walk;
    const lift = Math.max(0, Math.cos(step * TAU + phase)) * 4 * walk;
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(hip - wide * 0.75, -24 + bob);
    g.quadraticCurveTo(hip - wide * 0.7 + swing * 0.5, -10, hip - wide * 0.5 + swing, -1 - lift);
    g.quadraticCurveTo(hip + swing, 0.8 - lift, hip + wide * 0.75 + swing, -0.6 - lift);
    g.quadraticCurveTo(hip + wide * 0.8 + swing, -5 - lift, hip + wide * 0.55 + swing * 0.7, -9 - lift * 0.5);
    g.quadraticCurveTo(hip + wide * 0.6, -16, hip + wide * 0.8, -24 + bob);
    g.closePath();
    g.fill();
    if (!fine) return;
    // Claws.
    g.strokeStyle = tone.dark; g.lineWidth = 1.2; g.lineCap = 'round';
    for (const c of [0.2, 0.55, 0.9]) { g.beginPath(); g.moveTo(hip + wide * c * 0.75 + swing, -1.8 - lift); g.lineTo(hip + wide * c * 0.75 + 3 + swing, -0.2 - lift); g.stroke(); }
  };
  // The far side first.
  leg(18, 10, Math.PI, tone.belly);
  leg(-24, 11, 0, tone.belly);

  const light = g.createLinearGradient(0, -56, 0, -5);
  light.addColorStop(0, tone.back);
  light.addColorStop(0.34, tone.fur);
  light.addColorStop(1, tone.belly);

  g.fillStyle = light;
  g.beginPath();
  g.moveTo(-36, -9 + bob);
  g.bezierCurveTo(-51, -13 + bob, -54, -36 + bob, -43, -46 + bob);
  g.bezierCurveTo(-32, -56 + bob, 2, -59 + bob, 20, -52 + bob);
  g.bezierCurveTo(33, -47 + bob, 35, -26 + bob, 27, -13 + bob);
  g.bezierCurveTo(14, -6 + bob, -24, -5 + bob, -36, -9 + bob);
  g.closePath();
  g.fill();
  if (pouch > 0) {
    // It hangs low, near the back legs.
    g.beginPath();
    g.ellipse(-10, -10 + bob + 2.5 * pouch, 17, 6 + 5 * pouch, 0.06, 0, TAU);
    g.fill();
  }
  if (fine) {
    // Short hairs along the back and the side.
    g.lineWidth = 0.7; g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const [u, v] = [(i * 0.7549) % 1, (i * 0.5698) % 1];
      const [hx, hy] = [mix(-44, 18, u), mix(-50, -16, v) + Math.abs(u - 0.5) * 8 + bob];
      g.strokeStyle = v < 0.45 ? tone.back : tone.dark;
      g.globalAlpha = there * (v < 0.45 ? 0.5 : 0.22);
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - 3.4, hy + 1.6); g.stroke();
    }
    g.globalAlpha = there;
  }
  // The near legs grow out of the body, without an edge.
  const near = g.createLinearGradient(0, -25, 0, -11);
  near.addColorStop(0, `${tone.fur}00`); near.addColorStop(1, tone.fur);
  leg(21, 11.5, 0, near);
  leg(-28, 13, Math.PI, near);

  // The head turns at the neck.
  const big = young ? 1.22 : 1;
  g.translate(21, -36 + bob + nose * 6);
  g.rotate(nose * 0.62);
  g.scale(big, big);
  const ear = (ex: number, lean: number, colour: string, inside?: string) => {
    g.fillStyle = colour;
    g.beginPath(); g.moveTo(ex - 6, -10); g.quadraticCurveTo(ex - 7 + lean, -22, ex + 1 + lean, -29); g.quadraticCurveTo(ex + 6 + lean * 0.5, -20, ex + 6, -9); g.closePath(); g.fill();
    if (!inside) return;
    g.fillStyle = inside;
    g.beginPath(); g.moveTo(ex - 2.6, -12); g.quadraticCurveTo(ex - 3 + lean, -20, ex + 0.9 + lean, -25); g.quadraticCurveTo(ex + 3 + lean * 0.5, -18, ex + 3, -11); g.closePath(); g.fill();
  };
  ear(8, 2, tone.belly);
  const face0 = g.createLinearGradient(0, -18, 0, 15);
  face0.addColorStop(0, tone.back); face0.addColorStop(0.45, tone.fur); face0.addColorStop(1, tone.belly);
  g.fillStyle = face0;
  g.beginPath();
  g.moveTo(-10, -13);
  g.bezierCurveTo(0, -19, 13, -16, 20, -10);
  g.bezierCurveTo(27, -7, 32, -3, 31.5, 4);
  g.bezierCurveTo(31, 10, 24, 14, 14, 14.5);
  g.bezierCurveTo(4, 15, -8, 15, -13, 9);
  g.bezierCurveTo(-18, 1, -17, -9, -10, -13);
  g.closePath();
  g.fill();
  // The broad pale muzzle, and the nose.
  g.fillStyle = tone.muzzle;
  g.beginPath(); g.ellipse(23.5, 3.5, 8, 8.6, 0.25, 0, TAU); g.fill();
  g.fillStyle = tone.dark;
  g.beginPath(); g.ellipse(29.6, -0.6, 2.5, 4, -0.15, 0, TAU); g.fill();
  if (fine) {
    g.strokeStyle = tone.dark; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(29, 7.5); g.quadraticCurveTo(24, 10.6, 18, 9.4); g.stroke();
    g.strokeStyle = tone.back; g.lineWidth = 0.45;
    for (const [a, l] of [[0.1, 11], [0.38, 12], [0.7, 11], [1, 9]] as const) { g.beginPath(); g.moveTo(24.5, 4.5); g.quadraticCurveTo(25 + Math.cos(a) * l * 0.5, 4 + Math.sin(a) * l * 0.4, 24 + Math.cos(a) * l, 5 + Math.sin(a) * l); g.stroke(); }
  }
  // The dark patch round the eye.
  g.fillStyle = tone.dark;
  g.globalAlpha = there * 0.45;
  g.beginPath(); g.ellipse(11.5, -4.4, 5, 4, 0.2, 0, TAU); g.fill();
  g.globalAlpha = there;
  if (shut) {
    g.strokeStyle = tone.eye; g.lineWidth = 1.3; g.beginPath(); g.arc(11.7, -5.4, 2.6, 0.4, 2.7); g.stroke();
  } else {
    g.fillStyle = shine ? '#ffffff' : tone.eye;
    g.beginPath(); g.arc(11.8, -4.6, shine ? 2.8 : 2.2, 0, TAU); g.fill();
    if (!shine && fine) { g.fillStyle = 'rgb(255 255 255 / .85)'; g.beginPath(); g.arc(12.5, -5.4, 0.7, 0, TAU); g.fill(); }
  }
  ear(0, -1, tone.fur, tone.ear);
  if (collar) {
    g.strokeStyle = '#2b1d22'; g.lineWidth = 4.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-10.5, -13); g.quadraticCurveTo(-16.5, 0, -11.5, 12); g.stroke();
    g.fillStyle = '#ffb27a';
    g.beginPath(); g.ellipse(-12.4, 11, 4.2, 4.8, 0.2, 0, TAU); g.fill();
  }
  g.restore();
}

/** Curled up on its side, asleep. breath runs from 0 to 1. */
export function drawSleeper(g: Ctx, { x, y, long, face = 1, tone = NIGHT, breath = 0 }: { x: number; y: number; long: number; face?: number; tone?: Tone; breath?: number }): void {
  g.save();
  g.translate(x, y);
  g.scale((long / 100) * face, (long / 100) * (1 + 0.025 * breath));
  const light = g.createLinearGradient(0, -48, 0, 0);
  light.addColorStop(0, tone.back); light.addColorStop(0.4, tone.fur); light.addColorStop(1, tone.belly);
  g.fillStyle = light;
  g.beginPath(); g.moveTo(-42, -1); g.bezierCurveTo(-58, -14, -44, -46, -8, -47); g.bezierCurveTo(26, -47, 46, -30, 44, -12); g.bezierCurveTo(43, -2, 30, 0, 20, 0); g.closePath(); g.fill();
  // The head rests on the front paws.
  g.fillStyle = tone.belly;
  g.beginPath(); g.ellipse(26, -4, 20, 5, 0, 0, TAU); g.fill();
  g.fillStyle = tone.fur;
  g.beginPath(); g.moveTo(8, -26); g.quadraticCurveTo(3, -38, 10, -43); g.quadraticCurveTo(18, -37, 19, -27); g.closePath(); g.fill();
  g.fillStyle = light;
  g.beginPath(); g.moveTo(4, -22); g.bezierCurveTo(12, -34, 30, -31, 40, -21); g.bezierCurveTo(52, -16, 50, -4, 38, -3); g.bezierCurveTo(20, -1, 0, -6, 4, -22); g.closePath(); g.fill();
  g.fillStyle = tone.muzzle; g.beginPath(); g.ellipse(40, -11, 7, 6.6, 0.2, 0, TAU); g.fill();
  g.fillStyle = tone.dark; g.beginPath(); g.ellipse(46, -13.5, 2.2, 3.2, -0.2, 0, TAU); g.fill();
  g.strokeStyle = tone.eye; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.arc(26, -18, 3, 0.4, 2.7); g.stroke();
  g.restore();
}

/** From above, as a bird would see it. angle is the way it looks. */
export function drawAbove(g: Ctx, { x, y, long, angle, step = 0, walk = 0, collar, tone = NIGHT }: { x: number; y: number; long: number; angle: number; step?: number; walk?: number; collar?: boolean; tone?: Tone }): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(long / 100, long / 100);
  // Its shadow, and its paws.
  g.fillStyle = 'rgb(20 8 10 / .35)'; g.beginPath(); g.ellipse(-4, 5, 48, 25, 0, 0, TAU); g.fill();
  g.fillStyle = tone.belly;
  for (const [px, py, phase] of [[20, 19, 0], [20, -19, Math.PI], [-26, 20, Math.PI], [-26, -20, 0]] as const) { g.beginPath(); g.ellipse(px + Math.sin(step * TAU + phase) * 8 * walk, py, 8, 5, 0, 0, TAU); g.fill(); }
  // Its behind sways from side to side.
  const sway = Math.sin(step * TAU) * 0.07 * walk;
  g.rotate(sway);
  const light = g.createLinearGradient(0, -24, 0, 24);
  light.addColorStop(0, tone.fur); light.addColorStop(0.45, tone.back); light.addColorStop(1, tone.fur);
  g.fillStyle = light;
  g.beginPath(); g.ellipse(-12, 0, 36, 22, 0, 0, TAU); g.fill();
  g.rotate(-sway * 1.6);
  if (collar) { g.strokeStyle = '#ffb27a'; g.lineWidth = 5; g.beginPath(); g.moveTo(18, -16); g.quadraticCurveTo(23, 0, 18, 16); g.stroke(); }
  g.fillStyle = tone.fur;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(24, 11 * s); g.lineTo(17, 23 * s); g.lineTo(31, 14 * s); g.closePath(); g.fill(); }
  g.fillStyle = light;
  g.beginPath(); g.ellipse(32, 0, 17, 14.5, 0, 0, TAU); g.fill();
  g.fillStyle = tone.muzzle; g.beginPath(); g.ellipse(43, 0, 7, 9.5, 0, 0, TAU); g.fill();
  g.fillStyle = tone.dark; g.beginPath(); g.ellipse(48.5, 0, 2.4, 4.6, 0, 0, TAU); g.fill();
  g.restore();
}

/** Two little pictures of a wombat, for when there are many: they are drawn once and then stamped. */
const stamps = new Map<string, HTMLCanvasElement>();
export function stampWombat(g: Ctx, pose: { x: number; y: number; long: number; face: number; nose: number; tone?: Tone; name?: string }, dense: number): void {
  const long = Math.max(6, Math.round(pose.long / 2) * 2);
  const key = `${long} ${pose.nose > 0.5} ${pose.name ?? ''} ${dense.toFixed(2)}`;
  let stamp = stamps.get(key);
  if (!stamp) {
    if (stamps.size > 90) stamps.clear();
    stamp = document.createElement('canvas');
    [stamp.width, stamp.height] = [Math.ceil(long * 1.3 * dense), Math.ceil(long * 0.9 * dense)];
    const s = stamp.getContext('2d')!;
    s.scale(dense, dense);
    drawWombat(s, { x: long * 0.6, y: long * 0.84, long, nose: pose.nose > 0.5 ? 1 : 0, ...(pose.tone ? { tone: pose.tone } : {}) });
    stamps.set(key, stamp);
  }
  const k = pose.long / long;
  g.save();
  g.translate(pose.x, pose.y);
  g.scale(pose.face * k, k);
  g.drawImage(stamp, -long * 0.6, -long * 0.84, long * 1.3, long * 0.9);
  g.restore();
}

/** The dots of a canvas for each point it is drawn at. */
export const denseOf = (g: Ctx, w: number): number => clamp(g.canvas.width / w, 0.5, 3);
