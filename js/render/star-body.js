// A estrela de perto: superfície com convecção, manchas, coroa e os efeitos próprios de cada tipo.
import * as THREE from 'three';
import { frame } from '../universe/sky.js';
import { makeRng } from '../core/rng.js';
import { starColor } from '../stellar/evolution.js';
import { describeStar } from '../stellar/star.js';
import { bodyVert, bodyFrag, RSUN_LY } from './glsl-stars.js';

const val = (value) => ({ value }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** Eixo de rotação da estrela, sorteado e fixo. */
export function starFrame(st) { const r = makeRng(st.seed ^ 0xa715), v = () => [r.gauss(), r.gauss(), r.gauss()]; return frame(v(), v()); }
export const starRadius = (st) => st.s.R * RSUN_LY;

/** Aparência de cada fase: granulação, contraste, manchas, borda, coroa, proeminências, borda difusa, vento. */
function style(st) {
  const { kind, T, m, R, period, magnetar } = st.s, cool = clamp((7200 - T) / 3800), giant = clamp(Math.log10(R) / 2.6);
  const o = { gran: 15, contrast: 0.25 + 0.4 * cool, spots: 0.25 * cool, limb: 0.35 + 0.35 * cool, light: 1.12 + 0.3 * cool, corona: 0.36, prom: 0.6 * cool, soft: 0, wind: 0, spin: 0.02, beam: 0, field: 0 };
  if (kind === 'ms' && T < 3900) Object.assign(o, { gran: 19, contrast: 0.42, spots: 0.45 + 0.35 * clamp((3 - st.age) / 3), prom: 1, corona: 0.36, light: 1.45 });
  if (kind === 'ms' && T > 7200) Object.assign(o, { gran: 9, contrast: 0.2 + 0.12 * clamp((12000 - T) / 5000), spots: 0, prom: 0, corona: 0.6 + clamp(m / 60) * 0.4, light: 1.35, spin: 0.09, wind: clamp((m - 18) / 60) * 0.5 });
  if (['sub', 'clump', 'rgb', 'agb', 'cepheid', 'bright', 'ysg', 'hb'].includes(kind)) Object.assign(o, { gran: 13 - 10 * giant, contrast: 0.2 + 0.55 * cool * (0.6 + 0.6 * giant), spots: 0.2 * cool, soft: 0.05 * giant ** 2, prom: 0.4 * cool, spin: 0.012 });
  if (kind === 'bright' || kind === 'bsg') Object.assign(o, { gran: 7, contrast: 0.26, spots: 0, corona: 0.7, light: 1.3, wind: 0.18 });
  if (kind === 'rsg' || kind === 'agb') Object.assign(o, { gran: 2.6, contrast: 0.72, spots: 0, soft: 0.06, limb: 0.6, corona: 0.5, prom: 0.35, light: 1.6, wind: 0.2, spin: 0.005 });
  if (kind === 'carbon') Object.assign(o, { gran: 2.2, contrast: 0.85, spots: 0.2, soft: 0.08, limb: 0.65, corona: 0.5, light: 1.7, wind: 0.4, spin: 0.005 });
  if (kind === 'lbv') Object.assign(o, { gran: 5, contrast: 0.35, spots: 0, soft: 0.06, corona: 0.9, wind: 1.3, light: 1.6 });
  if (kind === 'wr') Object.assign(o, { gran: 6, contrast: 0.2, spots: 0, prom: 0, soft: 0.12, corona: 1.1, wind: 1.6, light: 1.8, spin: 0.05 });
  if (kind === 'wd') Object.assign(o, { gran: 24, contrast: 0.05, spots: 0, prom: 0, limb: 0.45, corona: 0.4, light: 1.4, spin: 0.05 });
  if (kind === 'ns') Object.assign(o, { gran: 5, contrast: 0.3, spots: 0, prom: 0, limb: 0.35, corona: 0.7, light: 1.7, spin: magnetar ? 0.8 : clamp(6.283 / period, 0.5, 9), beam: period < 5 && !magnetar ? 1.1 : magnetar ? 0.25 : 0, field: magnetar ? 1.3 : 0.35 });
  if (st.id.endsWith('*sol')) Object.assign(o, { gran: 27, contrast: 0.42, spots: 0.3, spotSize: 8 });
  return o;
}

export class Body {
  constructor(scene, order) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: bodyVert, fragmentShader: bodyFrag, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uCamRot: val(new THREE.Matrix3()), uTan: val(new THREE.Vector2()), uCam: val(new THREE.Vector3()), uCol: val(new THREE.Vector3()), uCool: val(new THREE.Vector3()), uAir: val(new THREE.Vector3(1, 1, 1)),
        ...Object.fromEntries(['uPx', 'uFade', 'uTime', 'uSeed', 'uKind', 'uGran', 'uContrast', 'uSpots', 'uLimb', 'uLight', 'uCorona', 'uProm', 'uSoft', 'uWind', 'uOblate', 'uSpin', 'uBeam', 'uField', 'uSpotSize'].map((n) => [n, val(0)])) } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh);
  }
  dress(st) {
    this.id = st.id; const u = this.mat.uniforms, o = style(st), { T, kind } = st.s, warm = (c, p) => c.map((x) => x ** p);
    this.inv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...starFrame(st)))).transpose();
    u.uCol.value.set(...warm(starColor(T, kind), T < 4500 ? 1.35 : T < 6500 ? 2.6 : 1.5)); u.uCool.value.set(...warm(starColor(T * 0.74, kind), 1.35)); u.uSeed.value = (st.seed % 991) * 0.173; u.uOblate.value = describeStar(st).oblate;
    for (const [k, v] of Object.entries({ uGran: o.gran, uContrast: o.contrast, uSpots: o.spots, uLimb: o.limb, uLight: o.light, uCorona: o.corona, uProm: o.prom, uSoft: o.soft, uWind: o.wind, uSpin: o.spin, uBeam: o.beam, uField: o.field, uSpotSize: o.spotSize ?? 4.6 })) u[k].value = v;
  }
  update(st, rel, d, camera, { px, time }) {
    if (st.s.kind === 'bh') { this.mesh.visible = false; return 0; } // quem o desenha é a lente (hole.js)
    const R = starRadius(st), ang = R / d * px, x = clamp((ang - 1) / 2.5);
    this.mesh.visible = x > 0; if (!this.mesh.visible) return 0;
    if (this.id !== st.id) this.dress(st);
    const u = this.mat.uniforms, t = Math.tan(camera.fov * Math.PI / 360);
    u.uCam.value.set(-rel[0] / R, -rel[1] / R, -rel[2] / R).applyMatrix3(this.inv);
    u.uCamRot.value.copy(this.inv).multiply(new THREE.Matrix3().setFromMatrix4(camera.matrixWorld)); u.uTan.value.set(t * camera.aspect, t);
    u.uPx.value = px; u.uFade.value = x * x * (3 - 2 * x); u.uTime.value = time % 6283.185; return ang;
  }
}

export class StarBodies {
  constructor(scene) { this.pool = [1100, 1101, 1102].map((o) => new Body(scene, o)); this.size = 0; }
  /** @param list [{ s, rel, d }] até três estrelas; a mais distante é desenhada antes */
  update(list, camera, view) {
    this.size = 0; const far = [...list].sort((a, b) => b.d - a.d);
    this.pool.forEach((b, i) => { const e = far[i]; b.d = e?.d; b.star = e?.s; b.rel = e?.rel; if (!e) b.mesh.visible = false; else this.size = Math.max(this.size, b.update(e.s, e.rel, e.d, camera, view)); });
    return this.size;
  }
}

/** Miniatura da estrela em um <canvas>. */
export function starThumb(st, canvas) {
  const S = canvas.width, ctx = canvas.getContext('2d'), img = ctx.createImageData(S, S), { T, kind, R } = st.s, c = starColor(T, kind), hot = T > 7000, r0 = kind === 'ns' ? 0.09 : kind === 'wd' ? 0.17 : clamp(0.3 + 0.11 * Math.log10(R + 0.05), 0.2, 0.62);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const X = (x + 0.5) / S * 2 - 1, Y = (y + 0.5) / S * 2 - 1, b = Math.hypot(X, Y) / r0, i = (y * S + x) * 4, mu = Math.sqrt(Math.max(0, 1 - b * b)), aa = clamp((1 - b) * r0 * S / 2 + 0.5), edge = clamp((1 - Math.hypot(X, Y)) * 3);
    for (let k = 0; k < 3; k++) { const disc = (c[k] * (0.35 + 0.85 * mu) + (hot ? 0.45 : 0.16) * mu ** 3) * 1.25, glow = c[k] * 0.55 * Math.exp(-Math.max(0, b - 1) * (kind === 'ns' ? 0.9 : 3)) * edge; img.data[i + k] = 255 * (1 - Math.exp(-(disc * aa + glow * (1 - aa)) * 1.7)) ** 0.75; }
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
