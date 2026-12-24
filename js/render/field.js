// Campo de galáxias distantes: um THREE.Points por nível da hierarquia, reconstruído conforme a nave anda.
import * as THREE from 'three';
import { CELL, LEVELS, VIEW_CELLS } from '../config.js';
import { getCell } from '../universe/cells.js';
import { fieldVert, fieldFrag } from './glsl.js';

const N = VIEW_CELLS, BALL = [];
for (let x = -N; x <= N; x++) for (let y = -N; y <= N; y++) for (let z = -N; z <= N; z++)
  if (x * x + y * y + z * z <= N * N) BALL.push([x, y, z]);
BALL.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

const CAP = [16000, 16000, 24000, 24000, 34000, 44000];

class Level {
  constructor(k) {
    this.k = k; this.f = 4 ** k; this.size = CELL * this.f; this.items = []; this.center = null; this.alpha = 0;
    const geo = this.geo = new THREE.BufferGeometry(), cap = CAP[k];
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.dat = new Float32Array(cap * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aData', new THREE.BufferAttribute(this.dat, 2));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: fieldVert, fragmentShader: fieldFrag, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uOffset: { value: new THREE.Vector3() }, uPx: { value: 1 }, uAlpha: { value: 0 }, uView: { value: N - 0.5 }, uDpr: { value: 1 }, uCell: { value: this.size } },
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = k;
  }

  /** Posição da câmera em unidades de célula deste nível, separada em inteiro + fração. */
  locate(p) {
    return p.c.map((c, i) => { const n = Math.floor(c / this.f); return [n, (c - n * this.f + p.l[i] / CELL) / this.f]; });
  }

  rebuild(c) {
    this.center = c; this.items.length = 0;
    const { pos, col, dat, f, size } = this, cap = CAP[this.k];
    let n = 0;
    for (const [x, y, z] of BALL) {
      for (const g of getCell(this.k, c[0] + x, c[1] + y, c[2] + z)) {
        if (n >= cap) break;
        for (let i = 0; i < 3; i++) {
          pos[n * 3 + i] = (g.pos.c[i] - c[i] * f + g.pos.l[i] / CELL) / f;
          col[n * 3 + i] = g.color[i];
        }
        dat[n * 2] = g.R / size;
        dat[n * 2 + 1] = 0.4 + 1.7 * Math.max(0, Math.min(1, (g.logM - 7) / 4.8)) ** 4 * ((g.seed % 97) / 97) ** 2;
        this.items.push(g); n++;
      }
    }
    this.geo.setDrawRange(0, n);
    for (const a of Object.values(this.geo.attributes)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}

export class Field {
  constructor(scene) {
    this.levels = Array.from({ length: LEVELS }, (_, k) => new Level(k));
    for (const l of this.levels) scene.add(l.points);
    this.near = [];
  }

  /** @param speed anos-luz por segundo; níveis finos somem quando a nave é rápida demais para eles */
  update(camPos, speed, dt, px, dpr, light = 1) {
    let budget = 1;
    for (let k = LEVELS - 1; k >= 0; k--) {
      const l = this.levels[k], at = l.locate(camPos), c = at.map((a) => a[0]);
      const blur = speed * Math.min(dt, 0.05) / l.size;
      const stale = !l.center || c.some((v, i) => v !== l.center[i]);
      const fast = blur > 0.3;
      if (stale && !fast && (budget > 0 || !l.center)) { l.rebuild(c); budget--; }
      const jump = l.center && Math.max(...c.map((v, i) => Math.abs(v - l.center[i])));
      const goal = fast || jump > 1 ? 0 : 1;
      l.alpha += (goal - l.alpha) * Math.min(1, dt * (goal ? 2.5 : 9));
      if (jump > N) l.alpha = 0;
      const u = l.mat.uniforms;
      if (l.center) u.uOffset.value.set(...at.map((a, i) => l.center[i] - a[0] - a[1]));
      u.uAlpha.value = l.alpha * light; u.uPx.value = px; u.uDpr.value = dpr;
      l.points.visible = l.alpha * light > 0.01;
      l.live = goal === 1 && !!l.center;
    }
  }

  /** Galáxias nas 27 células vizinhas de cada nível: candidatas a serem desenhadas com detalhe. */
  neighbours(camPos) {
    const out = [];
    for (const l of this.levels) {
      if (!l.live) continue;
      const c = l.locate(camPos).map((a) => a[0]);
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++)
        for (const g of getCell(l.k, c[0] + x, c[1] + y, c[2] + z)) out.push(g);
    }
    return out;
  }
}
