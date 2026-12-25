import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, MeshStandardMaterial, RedFormat, RepeatWrapping, type MeshStandardMaterialParameters } from 'three';
import { GROUND } from './body.ts';
import { grit } from './grit.ts';

/** What everything on the plain shares: the time, how far the ground has gone by, how the wombat's body lies over it, and the pattern of the sand. */
export interface Plain { uTime: { value: number }; uGone: { value: number }; uGrit: { value: DataTexture } }
export type Matter = MeshStandardMaterial | MeshLambertMaterial;

/** What things are made of. Without a graphics card nothing shines, which is much less work. */
export function matter(weak: boolean, { roughness, ...rest }: MeshStandardMaterialParameters): Matter {
  return weak ? new MeshLambertMaterial(rest) : new MeshStandardMaterial({ roughness, ...rest });
}

/** The pattern repeats after this many units, and the whole plain after four of them. */
export const TILE = 12;
export const AROUND = TILE * 4;

export function makePlain(size: 128 | 256): Plain {
  const picture = new DataTexture(grit(size), size, size, RedFormat);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  // The ground is seen from low down.
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  return { uTime: { value: 0 }, uGone: { value: 0 }, uGrit: { value: picture } };
}

/** The shadow of the wombat on the ground, 0 to 1, and a darker one under each foot. The sun has just gone down behind it, so it falls towards the visitor. */
const SHADE = `
float shadeAt(vec2 p) {
  vec2 q = p - vec2(-.2, .35);
  float body = exp(-(q.x * q.x / 17. + q.y * q.y / 4.6));
  float feet = 0.;
  feet += exp(-dot(p - vec2(1.4, 1.1), p - vec2(1.4, 1.1)) * 2.2) + exp(-dot(p - vec2(1.4, -1.1), p - vec2(1.4, -1.1)) * 2.2);
  feet += exp(-dot(p - vec2(-2.7, 1.15), p - vec2(-2.7, 1.15)) * 1.8) + exp(-dot(p - vec2(-2.7, -1.15), p - vec2(-2.7, -1.15)) * 1.8);
  return clamp(body * .8 + feet * .4, 0., 1.);
}`;

/** Adds to a material: the wombat's soft shadow, and anything else `move` and `paint` say. `vAt` is where a point is on the plain. */
export function onPlain<M extends Matter>(material: M, plain: Plain, { move = '', paint = '' }: { move?: string; paint?: string } = {}): M {
  material.dithering = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, plain);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uTime, uGone;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 onIt = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          onIt = instanceMatrix * onIt;
        #endif
        vAt = (modelMatrix * onIt).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float uTime, uGone; uniform sampler2D uGrit;\n${SHADE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${paint}
        diffuseColor.rgb *= mix(vec3(1.), vec3(.3, .27, .4), shadeAt(vAt.xz) * smoothstep(1.6, -.2, vAt.y - (${GROUND})));`);
  };
  material.customProgramCacheKey = () => `plain${material.type}${move}${paint}`;
  return material;
}

/** Moves something that stands on the plain along with it, and brings it back on the other side. For instances. */
export const GOES_BY = `
  float slid = mod(instanceMatrix[3].x - uGone + ${(AROUND / 2).toFixed(1)}, ${AROUND.toFixed(1)}) - ${(AROUND / 2).toFixed(1)};
  float there = slid - instanceMatrix[3].x;`;
