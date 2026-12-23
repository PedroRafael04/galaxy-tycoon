// Galáxias próximas: cada uma ganha um mapa pintado proceduralmente e é desenhada como volume.
import * as THREE from 'three';
import { describe } from '../universe/galaxy.js';
import { bakeVert, bakeFrag, volVert, volFrag, starVert, fieldFrag } from './glsl.js';

const POOL = 44, HI = 1024, LO = 256;
const v3 = (a) => new THREE.Vector3(...a);
export const JET_COLOR = [0.42, 0.62, 1];

export class Galaxies {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.live = new Map();
    this.box = new THREE.BoxGeometry(2, 2, 2);
    this.bakeScene = new THREE.Scene(); this.bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.bakeMat = new THREE.ShaderMaterial({ vertexShader: bakeVert, fragmentShader: bakeFrag, depthTest: false, blending: THREE.NoBlending,
      uniforms: Object.fromEntries(['uSeed', 'uKind', 'uArms', 'uPitch', 'uBar', 'uSharp', 'uFloc', 'uWind', 'uDust', 'uHii', 'cCore', 'cDisk', 'cArm', 'cHii'].map((n) => [n, { value: 0 }])) });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bakeMat); quad.frustumCulled = false;
    this.bakeScene.add(quad);
    this.stars = null;
  }

  target(size, mips = true) {
    return new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: mips, magFilter: THREE.LinearFilter,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
  }

  bake(g, rt) {
    const v = describe(g).visual, u = this.bakeMat.uniforms, c = g.colors;
    u.uSeed.value = (g.seed % 977) * 0.37 + 3; u.uKind.value = v.kind; u.uArms.value = v.arms; u.uPitch.value = v.pitch;
    u.uBar.value = v.bar; u.uSharp.value = v.sharp; u.uFloc.value = v.floc; u.uWind.value = v.wind; u.uDust.value = v.dust; u.uHii.value = v.hii;
    u.cCore.value = v3(c.core); u.cDisk.value = v3(c.disk); u.cArm.value = v3(c.arm); u.cHii.value = v3(c.hii);
    this.renderer.setRenderTarget(rt); this.renderer.render(this.bakeScene, this.bakeCam); this.renderer.setRenderTarget(null);
  }

  /** Pixels do mapa (usados para semear estrelas e desenhar miniaturas). */
  pixels(g, size) {
    const rt = this.target(size, false), buf = new Uint8Array(size * size * 4);
    this.bake(g, rt); this.renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf); rt.dispose();
    return buf;
  }

  create(g) {
    const v = describe(g).visual, d = describe(g), disc = v.kind !== 1;
    const rt = disc ? this.target(LO) : null; if (rt) this.bake(g, rt);
    const z = Math.max(disc ? v.height * 4 + Math.abs(v.warp) + v.puff : 1.3, (0.05 + v.bulge * 0.17) * 4, d.bh.jets ? d.bh.jetLen + 0.75 : 0);
    const xy = disc ? 1.02 : 1.3;
    const mat = new THREE.ShaderMaterial({
      vertexShader: volVert, fragmentShader: volFrag, side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(xy, xy, z) }, uRot: { value: new THREE.Matrix3() },
        uMap: { value: rt?.texture ?? null }, uTex: { value: LO }, uH: { value: v.height }, uWarp: { value: v.warp }, uDisc: { value: disc ? 1 : 0 },
        uBulge: { value: v.bulge }, uQ: { value: v.bulgeQ }, uShell: { value: v.shells }, uPuff: { value: v.puff }, uFade: { value: 0 }, uGain: { value: 1 },
        uJet: { value: d.bh.jetLen }, uPx: { value: 1 }, uSteps: { value: 12 }, uTime: { value: 0 },
        cCore: { value: v3(g.colors.core) }, cDisk: { value: v3(g.colors.disk) }, cJet: { value: v3(JET_COLOR) },
      },
    });
    const mesh = new THREE.Mesh(this.box, mat); mesh.frustumCulled = false;
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...g.quat)));
    mat.uniforms.uRot.value.copy(rot);
    this.scene.add(mesh);
    return { g, rt, mesh, mat, rot, inv: rot.clone().transpose(), tex: LO, fade: 0 };
  }

  drop(id, e) { this.scene.remove(e.mesh); e.mat.dispose(); e.rt?.dispose(); this.live.delete(id); if (this.stars?.id === id) this.dropStars(); }
  dropStars() { this.scene.remove(this.stars.points); this.stars.points.geometry.dispose(); this.stars.points.material.dispose(); this.stars = null; }

  /** @param list [{ g, rel, d }] vizinhas, com vetor câmera->galáxia */
  update(list, { px, dpr, dt, time, nucleus }) {
    const want = list.filter((e) => e.g.R / e.d * px > 3 * dpr).sort((a, b) => b.g.R / b.d - a.g.R / a.d).slice(0, POOL);
    const ids = new Set(want.map((e) => e.g.id));
    for (const [id, e] of this.live) if (!ids.has(id)) this.drop(id, e);
    let budget = 3;
    want.sort((a, b) => b.d - a.d).forEach((w, order) => {
      let e = this.live.get(w.g.id);
      if (!e) { if (budget-- <= 0) return; this.live.set(w.g.id, e = this.create(w.g)); }
      const ang = w.g.R / w.d * px, u = e.mat.uniforms;
      if (e.rt && e.tex === LO && ang > 90 * dpr && budget-- > 0) {
        e.rt.dispose(); e.rt = this.target(HI); this.bake(w.g, e.rt); e.tex = HI; u.uMap.value = e.rt.texture; u.uTex.value = HI;
      }
      e.fade = Math.min(1, e.fade + dt * 2.5);
      const n = nucleus?.id === w.g.id ? nucleus.fade : 0;
      u.uCam.value.set(-w.rel[0] / w.g.R, -w.rel[1] / w.g.R, -w.rel[2] / w.g.R).applyMatrix3(e.inv);
      u.uFade.value = e.fade * (1 - n); u.uGain.value = Math.min(1, 0.015 + (w.d / w.g.R / 0.55) ** 0.95); // o olho se adapta ao clarão do bojo
      u.uPx.value = px; u.uTime.value = time;
      u.uSteps.value = ang < 30 ? 8 : ang < 160 ? 16 : 30;
      e.mesh.renderOrder = 20 + order; e.mesh.visible = n < 0.999;
    });

    // Estrelas individuais só na galáxia que ocupa mais tela
    const top = want[want.length - 1], big = top && top.g.R / top.d * px > 130 * dpr && this.live.get(top.g.id);
    if (this.stars && this.stars.id !== (big ? top.g.id : null)) this.dropStars();
    if (big) {
      if (!this.stars) this.stars = this.makeStars(top.g);
      const e = this.live.get(top.g.id), u = this.stars.points.material.uniforms, ang = top.g.R / top.d * px / dpr;
      u.uCam.value = e.mat.uniforms.uCam.value; u.uRot.value = e.rot; u.uDpr.value = dpr;
      u.uFade.value = e.mat.uniforms.uFade.value * Math.min(1, (ang - 130) / 500) * 1.1;
    }
  }

  makeStars(g) {
    const v = describe(g).visual, n = 60000, S = 256, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const G = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
    let cdf, px;
    if (v.kind !== 1) {
      px = this.pixels(g, S); cdf = new Float64Array(S * S); let s = 0;
      for (let i = 0; i < S * S; i++) cdf[i] = s += (px[i * 4] ** 2 + px[i * 4 + 1] ** 2 + px[i * 4 + 2] ** 2) ** 0.8;
    }
    const share = v.kind === 1 ? 1 : 0.18 + v.bulge * 0.4;
    for (let i = 0; i < n; i++) {
      let x, y, z, c;
      if (Math.random() < share) { // bojo: raio log-uniforme, para haver estrelas em toda escala de aproximação
        const r = v.kind === 1 ? 10 ** (-3.5 * Math.random() ** 1.6) * 0.9 : 10 ** (-0.75 - 3 * Math.random()) * (0.5 + v.bulge);
        const a = G(), b = G(), e = G(), l = Math.hypot(a, b, e) || 1;
        x = a / l * r; y = b / l * r; z = e / l * r * v.bulgeQ; c = g.colors.core;
      } else {
        const t = Math.random() * cdf[S * S - 1]; let lo = 0, hi = S * S - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < t) lo = m + 1; else hi = m; }
        x = ((lo % S) + Math.random()) / S * 2 - 1; y = (Math.floor(lo / S) + Math.random()) / S * 2 - 1;
        const r2 = x * x + y * y;
        z = -Math.log(1 - Math.random()) * v.height * (0.75 + 0.7 * r2) * (Math.random() < 0.5 ? -1 : 1) + v.warp * r2 * Math.sin(Math.atan2(y, x)) + v.puff * Math.sin(x * 7 + y * 3) * Math.sin(y * 6 - x * 2 + 1);
        const m = Math.max(px[lo * 4], px[lo * 4 + 1], px[lo * 4 + 2], 1);
        c = [px[lo * 4] / m, px[lo * 4 + 1] / m, px[lo * 4 + 2] / m];
      }
      const lum = 0.16 + 1.3 * Math.random() ** 12, w = Math.random() * 0.4;
      pos.set([x, y, z], i * 3); col.set(c.map((k) => (k * (1 - w) + w) * lum), i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: starVert, fragmentShader: fieldFrag, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uCam: { value: null }, uRot: { value: null }, uFade: { value: 0 }, uDpr: { value: 1 } } }));
    points.frustumCulled = false; points.renderOrder = 100; this.scene.add(points);
    return { id: g.id, points };
  }

  /** Miniatura em um <canvas>, vista de cima. */
  thumbnail(g, canvas) {
    const S = canvas.width, ctx = canvas.getContext('2d'), img = ctx.createImageData(S, S), v = describe(g).visual;
    const px = v.kind === 1 ? null : this.pixels(g, S), { core, disk } = g.colors, sb = 0.05 + v.bulge * 0.17;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, X = x / S * 2 - 1, Y = (y / S * 2 - 1);
      const r2 = v.kind === 1 ? X * X + (Y / v.bulgeQ) ** 2 : X * X + Y * Y;
      const b = v.kind === 1 ? 1.5 * Math.exp(-r2 / 0.012) + 0.7 * Math.exp(-r2 / 0.07) + 0.2 * Math.exp(-r2 / 0.3) : (1.2 * Math.exp(-r2 / (sb * sb)) + 0.3 * Math.exp(-r2 / (sb * sb * 4))) * (0.35 + v.bulge * 1.3);
      for (let k = 0; k < 3; k++) {
        const e = (px ? (px[i + k] / 255) ** 2 * 4 * (1 - px[i + 3] / 255 * 0.8) : 0) + b * (v.kind === 1 ? core[k] * 0.6 + disk[k] * 0.4 : core[k]);
        img.data[i + k] = 255 * (1 - Math.exp(-e * 1.7)) ** 0.8;
      }
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
}
