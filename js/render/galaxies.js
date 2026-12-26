// Galáxias próximas: cada uma ganha um mapa pintado proceduralmente e é desenhada como volume.
import * as THREE from 'three';
import { describe } from '../universe/galaxy.js';
import { tintAt } from '../universe/reddening.js';
import { makeRng } from '../core/rng.js';
import { readLater } from './gpu.js';
import { bakeVert, bakeFrag, volVert, volFrag, starVert, beaconVert, fieldFrag, mistFrag } from './glsl.js';

const POOL = 44, HI = 1024, LO = 256, SOFT = 0.5; // SOFT: resolução da galáxia vista de dentro nas placas de entrada, em relação à da cena
const v3 = (a) => new THREE.Vector3(...a);
export const JET_COLOR = [0.42, 0.62, 1];

/** Tamanho aparente, contando jatos e lóbulos. */
const reach = (e) => e.g.R * describe(e.g).visual.extent / e.d;

/**
 * Quanto aparece uma galáxia que não é a da nave: dentro de uma galáxia, o céu fica só para as estrelas dela.
 * Continuam à vista a que envolve a nave (uma anã dentro da Via Láctea, por exemplo) e a selecionada, que serve de rumo.
 */
export const others = (inside, d, R, chosen = false) => (chosen ? 1 : 1 - inside * Math.min(1, Math.max(0, (d / R - 1.05) / 0.35)));

export class Galaxies {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.live = new Map();
    this.box = new THREE.BoxGeometry(2, 2, 2);
    this.bakeScene = new THREE.Scene(); this.bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.bakeMat = new THREE.ShaderMaterial({ vertexShader: bakeVert, fragmentShader: bakeFrag, depthTest: false, blending: THREE.NoBlending,
      uniforms: Object.fromEntries(['uSeed', 'uKind', 'uArms', 'uPitch', 'uBar', 'uSharp', 'uFloc', 'uWind', 'uDust', 'uHii', 'uRing', 'uSpot', 'uHub', 'cCore', 'cDisk', 'cArm', 'cHii'].map((n) => [n, { value: 0 }])) });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bakeMat); quad.frustumCulled = false;
    this.bakeScene.add(quad);
    // Por dentro, a galáxia cobre a tela inteira e é de longe o que mais pesa em uma placa de entrada. Lá, ela é só névoa: calculada à parte, com
    // metade da resolução, custa um quarto e quase não muda. `soft` liga isso; as estrelas e o resto da cena continuam nítidos.
    this.soft = false; this.mist = new THREE.Scene(); this.haze = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.over = new THREE.Mesh(quad.geometry, new THREE.ShaderMaterial({ vertexShader: bakeVert, fragmentShader: mistFrag, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTex: { value: this.haze.texture } } }));
    this.over.frustumCulled = false; this.over.visible = false; scene.add(this.over);
    this.stars = null;
    const dot = new THREE.BufferGeometry(); dot.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    this.beacon = new THREE.Points(dot, new THREE.ShaderMaterial({ vertexShader: beaconVert, fragmentShader: fieldFrag, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uDir: { value: new THREE.Vector3(0, 0, -1) }, uCol: { value: new THREE.Vector3() }, uSize: { value: 1 } } }));
    this.beacon.frustumCulled = false; this.beacon.renderOrder = 15; this.beacon.visible = false; scene.add(this.beacon);
  }

  /** @param g galáxia selecionada ou de destino, ou null; rel: vetor nave->galáxia. O volume assume quando ela passa de alguns pixels. */
  light(g, rel, { px, dpr, light }) {
    const d = g && Math.hypot(...rel), ang = g ? g.R / d * px / dpr : 99, k = Math.min(1, Math.max(0, (9 - ang) / 6)); this.beacon.visible = k > 0; if (!k) return;
    const u = this.beacon.material.uniforms, t = tintAt(d), m = Math.max(...g.color); u.uDir.value.set(...rel).divideScalar(d); u.uCol.value.set(...g.color.map((c, i) => c / m * t[i] * 1.15 * k * light)); u.uSize.value = 7 * dpr;
  }

  target(size, mips = true) {
    return new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: mips, magFilter: THREE.LinearFilter,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
  }

  bake(g, rt) {
    const v = describe(g).visual, u = this.bakeMat.uniforms, c = g.colors;
    u.uSeed.value = (g.seed % 977) * 0.37 + 3; u.uKind.value = v.kind; u.uArms.value = v.arms; u.uPitch.value = v.pitch;
    u.uBar.value = v.bar; u.uSharp.value = v.sharp; u.uFloc.value = v.floc; u.uWind.value = v.wind; u.uDust.value = v.dust; u.uHii.value = v.hii;
    u.uRing.value = new THREE.Vector4(...v.ring); u.uSpot.value = new THREE.Vector4(...v.spot); u.uHub.value = new THREE.Vector4(v.inner, v.innerLight, v.spokes, v.disc);
    u.cCore.value = v3(c.core); u.cDisk.value = v3(c.disk); u.cArm.value = v3(c.arm); u.cHii.value = v3(c.hii);
    this.renderer.setRenderTarget(rt); this.renderer.render(this.bakeScene, this.bakeCam); this.renderer.setRenderTarget(null);
  }

  /** Pixels do mapa, usados para semear estrelas. */
  pixels(g, size) { // pedidos sem esperar: chegam alguns quadros depois
    const rt = this.target(size, false), r = this.renderer, gl = r.getContext(), old = r.getRenderTarget(); this.bake(g, rt); r.setRenderTarget(rt); const out = readLater(gl, size, size, gl.UNSIGNED_BYTE, new Uint8Array(size * size * 4)); r.setRenderTarget(old); rt.dispose(); return out;
  }

  /** @param size lado do mapa do disco, em pixels */
  create(g, size = LO) {
    const v = describe(g).visual, d = describe(g), disc = v.kind !== 1;
    const rt = disc ? this.target(size) : null; if (rt) this.bake(g, rt);
    const jet = v.jet ?? { len: 0, width: 1, gain: 0 }, lobe = v.lobe ?? { dist: 0, size: 1, gain: 0 }, wide = lobe.gain ? lobe.size * 2.6 : 0;
    const z = Math.max(disc ? v.height * 4 + Math.abs(v.warp) + v.puff : 1.35, v.bulgeSize * (disc ? 4 : 1), jet.len * 1.06, lobe.gain ? lobe.dist * 1.12 + wide : 0);
    const xy = Math.max(disc ? 1.02 : 1.35, disc ? v.bulgeSize * 4 : 0, wide, jet.len * 0.07 * jet.width);
    const mat = new THREE.ShaderMaterial({
      vertexShader: volVert, fragmentShader: volFrag, side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(xy, xy, z) }, uRot: { value: new THREE.Matrix3() },
        uMap: { value: rt?.texture ?? null }, uTex: { value: size }, uH: { value: v.height }, uWarp: { value: v.warp }, uDisc: { value: disc ? 1 : 0 },
        uBulge: { value: v.bulge }, uQ: { value: v.bulgeQ }, uIn: { value: 0 }, uDustIn: { value: Math.min(1, v.dust) * 5 }, uShell: { value: v.shells }, uPuff: { value: v.puff }, uFade: { value: 0 }, uGain: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
        uJet: { value: jet.len }, uJetW: { value: jet.width }, uJetG: { value: jet.gain }, uJetOne: { value: jet.one ?? 1 }, uLobe: { value: new THREE.Vector3(lobe.dist, lobe.size, lobe.gain) },
        uBs: { value: v.bulgeSize }, uCusp: { value: v.cusp }, uPlum: { value: v.plummer ? 1 : 0 }, uGlare: { value: v.glare }, uGlareR: { value: 1 }, uPx: { value: 1 }, uSteps: { value: 12 }, uTime: { value: 0 },
        cCore: { value: v3(g.colors.core) }, cDisk: { value: v3(g.colors.disk) }, cJet: { value: v3(v.jetColor ?? jet.color ?? JET_COLOR) },
      },
    });
    const mesh = new THREE.Mesh(this.box, mat); mesh.frustumCulled = false;
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...g.quat)));
    mat.uniforms.uRot.value.copy(rot);
    this.scene.add(mesh);
    return { g, rt, mesh, glare: v.glare, box: new THREE.Vector3(xy, xy, z), mat, rot, inv: rot.clone().transpose(), tex: size, fade: 0 };
  }

  /** Desenha à parte a galáxia que envolve a nave. */
  veil(e, cam, w, h) {
    const W = Math.max(2, Math.round(w * SOFT)), H = Math.max(2, Math.round(h * SOFT)), r = this.renderer, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); if (this.haze.width !== W || this.haze.height !== H) this.haze.setSize(W, H);
    this.over.renderOrder = e.mesh.renderOrder; this.over.visible = true; e.mat.uniforms.uPx.value *= SOFT; this.mist.add(e.mesh);
    r.setClearColor(0, 0); r.setRenderTarget(this.haze); r.clear(); r.render(this.mist, cam); r.setRenderTarget(null); r.setClearColor(col, al); this.scene.add(e.mesh); e.mesh.visible = false;
  }

  drop(id, e) { this.scene.remove(e.mesh); e.mat.dispose(); e.rt?.dispose(); this.live.delete(id); if (this.stars?.id === id) this.dropStars(); }
  revive() { for (const [id, e] of this.live) this.drop(id, e); this.dropStars(); } // os mapas foram embora com o WebGL
  dropStars() { const p = this.stars?.points; if (p) { this.scene.remove(p); p.geometry.dispose(); p.material.dispose(); } this.stars = null; }
  grains(few) {
    return new THREE.ShaderMaterial({ vertexShader: starVert, fragmentShader: fieldFrag, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uCam: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uFade: { value: 0 }, uDpr: { value: 1 }, uBig: { value: few ? 2 : 1 } } });
  }

  /** @param list [{ g, rel, d }] vizinhas, com vetor câmera->galáxia */
  update(list, { px, dpr, dt, time, nucleus, inside = 0, light = 1, goal = null, cam = null, wide = 0, high = 0 }) {
    this.over.visible = false;
    const want = list.filter((e) => reach(e) * px > 3 * dpr).sort((a, b) => reach(b) - reach(a)).slice(0, this.pool ?? POOL);
    const ids = new Set(want.map((e) => e.g.id));
    for (const [id, e] of this.live) if (!ids.has(id)) this.drop(id, e);
    let budget = 3; const top0 = want.reduce((m, e) => (!m || e.g.R / e.d > m.g.R / m.d ? e : m), null)?.g.id;
    want.sort((a, b) => b.d - a.d).forEach((w, order) => {
      let e = this.live.get(w.g.id);
      if (!e) { if (budget-- <= 0) return; this.live.set(w.g.id, e = this.create(w.g)); }
      const ang = w.g.R / w.d * px, u = e.mat.uniforms;
      if (e.rt && e.tex === LO && ang > 90 * dpr && budget-- > 0) {
        e.rt.dispose(); e.rt = this.target(HI); this.bake(w.g, e.rt); e.tex = HI; u.uMap.value = e.rt.texture; u.uTex.value = HI;
      }
      if (e.glare) { // o clarão tem tamanho de tela: o volume cresce com a distância para contê-lo inteiro
        const r = u.uGlareR.value = Math.max(2, 95 * dpr / ang);
        u.uBox.value.set(Math.max(e.box.x, r * 1.02), Math.max(e.box.y, r * 1.02), Math.max(e.box.z, r * 1.02));
      }
      e.fade = Math.min(1, e.fade + dt * 2.5);
      const n = nucleus?.id === w.g.id ? nucleus.fade : 0;
      u.uCam.value.set(-w.rel[0] / w.g.R, -w.rel[1] / w.g.R, -w.rel[2] / w.g.R).applyMatrix3(e.inv);
      const seen = w.g.id === top0 ? 1 : others(inside, w.d, w.g.R, w.g === goal);
      u.uFade.value = e.fade * (1 - n) * seen; u.uGain.value = light * describe(w.g).visual.glow * Math.min(1, 0.015 + Math.max(0.05, w.d / w.g.R / 0.55) ** 0.95); // o olho se adapta ao clarão do bojo, mas no centro sobra a luz das estrelas que não se distinguem
      u.uPx.value = px; u.uTime.value = time; u.uTint.value.set(...tintAt(w.d));
      const host = w.g.id === top0 ? inside : 0; u.uIn.value = host; u.uGain.value *= 1 - 0.72 * host; // de dentro o céu é escuro e as estrelas se destacam
      u.uSteps.value = Math.max(6, Math.round((host > 0.5 ? 40 : ang < 30 ? 8 : ang < 160 ? 16 : 30) * (this.steps ?? 1)));
      e.mesh.renderOrder = 20 + order; e.mesh.visible = n < 0.999 && seen > 0.002;
      if (this.soft && cam && host > 0.5 && !e.glare && e.mesh.visible) this.veil(e, cam, wide, high); // um clarão tem tamanho em pixels, e esse fica na cena
    });

    // Estrelas individuais só na galáxia que ocupa mais tela
    const top = want.reduce((m, e) => (!m || e.g.R / e.d > m.g.R / m.d ? e : m), null), big = top && top.g.R / top.d * px > 130 * dpr && this.live.get(top.g.id);
    if (this.stars && this.stars.id !== (big ? top.g.id : null)) this.dropStars();
    if (big) {
      if (!this.stars) this.stars = { id: top.g.id, job: this.makeStars(top.g), points: null };
      if (!this.stars.points) { const t = performance.now(); for (;;) { const r = this.stars.job.next(); if (r.done) { this.stars.points = r.value; break; } if (r.value === 'wait' || performance.now() - t > 3) return; } }
      const e = this.live.get(top.g.id), u = this.stars.points.material.uniforms, ang = top.g.R / top.d * px / dpr;
      u.uCam.value = e.mat.uniforms.uCam.value; u.uRot.value = e.rot; u.uDpr.value = dpr;
      u.uFade.value = e.mat.uniforms.uFade.value * Math.min(1, (ang - 130) / 500) * (describe(top.g).visual.grains < 6000 ? 3 : 1.1) * (1 - inside); // dentro da galáxia, as estrelas do censo assumem
    }
  }

  /** Semeia as estrelas em fatias, para não travar um quadro. */
  *makeStars(g) {
    const v = describe(g).visual, n = v.grains, S = 256, random = makeRng(g.seed ^ 0x57a5), few = n < 6000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const G = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(6.2832 * random());
    let cdf, px;
    if (v.kind !== 1) {
      let failed = false; this.pixels(g, S).then((x) => { px = x; }, () => { failed = true; }); while (!px) { if (failed) { failed = false; this.pixels(g, S).then((x) => { px = x; }, () => { failed = true; }); } yield 'wait'; }
      cdf = new Float64Array(S * S); let s = 0;
      for (let i = 0; i < S * S; i++) cdf[i] = s += (px[i * 4] ** 2 + px[i * 4 + 1] ** 2 + px[i * 4 + 2] ** 2) ** 0.8;
    }
    const share = v.kind === 1 || v.kind === 5 ? 1 : 0.18 + v.bulge * 0.4;
    for (let i = 0; i < n; i++) {
      if ((i & 511) === 511) yield;
      let x, y, z, c;
      if (random() < share) { // bojo: raio log-uniforme, para haver estrelas em toda escala de aproximação
        const r = v.plummer ? Math.min(1.5, 0.27 / Math.sqrt((random() * 0.97 + 0.01) ** (-2 / 3) - 1)) : v.kind === 1 ? 10 ** (-3.5 * random() ** 1.6) * 0.9 : 10 ** (-0.75 - 3 * random()) * (0.5 + v.bulge);
        const a = G(), b = G(), e = G(), l = Math.hypot(a, b, e) || 1;
        x = a / l * r; y = b / l * r; z = e / l * r * v.bulgeQ; c = g.colors.core;
      } else {
        const t = random() * cdf[S * S - 1]; let lo = 0, hi = S * S - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < t) lo = m + 1; else hi = m; }
        x = ((lo % S) + random()) / S * 2 - 1; y = (Math.floor(lo / S) + random()) / S * 2 - 1;
        const r2 = x * x + y * y;
        z = -Math.log(1 - random()) * v.height * (0.75 + 0.7 * r2) * (random() < 0.5 ? -1 : 1) + v.warp * r2 * Math.sin(Math.atan2(y, x)) + v.puff * Math.sin(x * 7 + y * 3) * Math.sin(y * 6 - x * 2 + 1);
        const m = Math.max(px[lo * 4], px[lo * 4 + 1], px[lo * 4 + 2], 1);
        c = [px[lo * 4] / m, px[lo * 4 + 1] / m, px[lo * 4 + 2] / m];
      }
      const lum = (few ? 1.1 : 0.16) + (few ? 3 : 1.3) * random() ** (few ? 5 : 12), w = random() * 0.4;
      pos.set([x, y, z], i * 3); col.set(c.map((k) => (k * (1 - w) + w) * lum), i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, this.grains(few));
    points.frustumCulled = false; points.renderOrder = 100; this.scene.add(points);
    return points;
  }

  /** Miniatura em um <canvas>, vista de cima. */
  thumbnail(g, canvas, studio) { const S = canvas.width; studio.expose(canvas, (describe(g).visual.kind === 1 ? Promise.resolve(null) : studio.cell(S, S, (rt) => this.bake(g, rt)).then((px) => px.map((x) => 255 * Math.min(1, Math.max(0, x))))).then((px) => this.sketch(g, S, px))); }
  sketch(g, S, px) {
    const data = new Uint8ClampedArray(S * S * 4), v = describe(g).visual, { core, disk } = g.colors, sb = v.bulgeSize;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, X = x / S * 2 - 1, Y = (y / S * 2 - 1);
      const r2 = v.kind === 1 ? X * X + (Y / v.bulgeQ) ** 2 : X * X + Y * Y;
      const b = v.plummer ? (0.25 + v.glow) * Math.exp(-r2 / 0.09) : v.kind === 1 ? 1.5 * Math.exp(-r2 / 0.012) + 0.7 * Math.exp(-r2 / 0.07) + 0.2 * Math.exp(-r2 / 0.3) : (1.2 * Math.exp(-r2 / (sb * sb)) + 0.3 * Math.exp(-r2 / (sb * sb * 4))) * (0.35 + v.bulge * 1.3);
      for (let k = 0; k < 3; k++) {
        const e = (px ? (px[i + k] / 255) ** 2 * 4 * (1 - px[i + 3] / 255 * 0.8) : 0) + b * (v.kind === 1 ? core[k] * 0.6 + disk[k] * 0.4 : core[k]);
        data[i + k] = 255 * (1 - Math.exp(-e * 1.7)) ** 0.8;
      }
      data[i + 3] = 255;
    }
    return data;
  }
}
