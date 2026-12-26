// Aquecimento: compila todos os shaders e prepara o lugar de chegada antes de o jogo começar.
//
// Um shader só compilaria quando o objeto dele aparecesse, e a nave engasgaria no meio do voo. Aqui todos são enviados de uma vez
// à placa, que os compila em paralelo, e depois cada um desenha poucos pixels, porque o driver ainda termina o trabalho no primeiro uso.
// O `kit` guarda um material de cada tipo para sempre: o Three.js apaga o programa quando o último material que o usa é descartado,
// e ele teria de ser compilado de novo na próxima galáxia.
import * as THREE from 'three';
import { galaxyById } from '../universe/cells.js';
import { censusOf } from '../stellar/census.js';
import { catalogOf, realNebulae } from '../nebula/catalog.js';
import { loadModels } from './models.js';

/** Devolve o controle ao navegador, para a barra de progresso andar. Funciona também com a aba em segundo plano. */
export const breathe = () => new Promise((done) => { const t = setTimeout(done, 60); if (!document.hidden) requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); done(); })); });
const MAPS = ['earth', 'earth-extra', 'moon', 'mars', 'jupiter', 'io', 'europa', 'ganymede'];

/** Espera a placa terminar o que já foi pedido, sem travar a página. */
async function drained(gl) {
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!f) return;
  const end = performance.now() + 20000; for (;;) { const s = gl.clientWaitSync(f, 0, 0); if (s !== gl.TIMEOUT_EXPIRED || performance.now() > end) break; await breathe(); }
  gl.deleteSync(f);
}

export class Warmup {
  constructor(engine) { this.engine = engine; this.kit = []; }
  /** Interrompe o preparo se o WebGL caiu: seguir em frente só recompilaria tudo à toa. */
  check() { if (this.engine.lost) throw new Error('WebGL perdido durante o preparo'); }

  /** Um exemplar de cada material que o jogo cria: [material, geometria, alvo]. */
  collect() {
    const { engine: E } = this, { galaxies, nebulae, planets, warp, composer } = E, home = galaxyById('0.0.0.0.0'), quad = new THREE.PlaneGeometry(2, 2), out = [];
    const seen = new Set(), add = (material, geometry = quad, target = 'scene') => { const key = material.vertexShader + material.fragmentShader + material.side; if (seen.has(key)) return; seen.add(key); out.push({ material, geometry, target }); };
    // geometria mínima, com todos os atributos que os pontos, riscos e linhas leem
    const bits = new THREE.BufferGeometry(); for (const [n, k] of Object.entries({ position: 3, iPos: 3, aColor: 3, aData: 3, aForm: 1, aNear: 1, aT: 1 })) bits.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k).fill(0.5), k));
    this.kept?.forEach((e) => { e.rt?.dispose(); e.mesh.material.dispose(); }); const volume = galaxies.create(home), cloud = nebulae.create(realNebulae(home)[0]); E.scene.remove(volume.mesh); this.kept = [volume, cloud];
    add(volume.mat, volume.mesh.geometry); add(cloud.mesh.material, cloud.mesh.geometry); add(galaxies.grains(false), bits);
    for (const m of [planets.terrain.ball, planets.terrain.rock]) add(m, planets.terrain.sample()); const { clouds, storm } = planets.terrain; clouds.prepare(); for (const m of [clouds.sky, clouds.mix, clouds.look]) add(m); add(clouds.march, quad, 'maps'); add(storm.bolt.material, storm.bolt.geometry); add(storm.drops.material, storm.drops.geometry); for (const [m, g] of planets.terrain.scatter.samples()) add(m, g); for (const m of [planets.solid, planets.deck, planets.gas]) add(m, quad, 'raw'); add(planets.join, quad, 'maps'); add(planets.lineMaterial([0, 0, 0]), bits); add(planets.beltMaterial([0, 0, 0], 1), bits);
    E.scene.traverse((o) => { if (o.material) add(o.material, o.isPoints || o.geometry.isInstancedBufferGeometry || !o.geometry.attributes.position ? bits : o.geometry); });
    for (const pass of composer.passes) for (const m of [pass === E.lens && pass.material, pass === E.pass && pass.material, pass.materialHighPassFilter, ...(pass.separableBlurMaterials ?? []), pass.compositeMaterial, pass.blendMaterial]) if (m) add(m);
    return out;
  }

  /** @param report (fração de 0 a 1, texto) */
  async compile(report) {
    const { engine: E } = this, r = E.renderer, gl = r.getContext(), old = r.getRenderTarget(), cam = E.camera, room = new THREE.Scene();
    const targets = { scene: new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false }), maps: E.planets.target(16, false), raw: E.planets.raws[0] };
    const models = loadModels(), kit = this.kit = this.collect(), of = (k) => (k.mesh ??= Object.assign(k.geometry.attributes.iPos ? new THREE.Points(k.geometry, k.material) : new THREE.Mesh(k.geometry, k.material), { frustumCulled: false }));
    for (const k of kit) { r.setRenderTarget(targets[k.target]); r.compile(of(k), cam, room); r.setRenderTarget(old); await breathe(); }
    const all = [...r.info.programs], end = performance.now() + 90000, N = all.length + kit.length; gl.flush();
    for (;;) { const n = all.filter((p) => p.isReady()).length; report(n / N, `Compilando shaders na placa de vídeo: ${n} de ${all.length}`); if (n === all.length || performance.now() > end) break; await breathe(); this.check(); }
    for (let i = 0; i < kit.length; i++) { // primeiro uso de cada um
      this.check(); room.clear(); room.add(of(kit[i])); r.setRenderTarget(targets[kit[i].target]); r.render(room, cam); r.setRenderTarget(old); await drained(gl);
      report((all.length + i + 1) / N, `Testando shaders na placa de vídeo: ${i + 1} de ${kit.length}`); await breathe();
    }
    room.clear(); targets.scene.dispose(); targets.maps.dispose(); await Promise.race([models, new Promise((r) => setTimeout(r, 15000))]); E.planets.terrain.scatter.rehearse(); await drained(gl);
  }

  /** Mapas reais de planetas e luas: baixados, decodificados e enviados à placa. */
  async maps(report) {
    const { planets, renderer } = this.engine, list = MAPS.map((n) => planets.image(`${n}.jpg`)), sent = new Set(), end = performance.now() + 15000;
    while (sent.size < list.length && performance.now() < end) {
      for (const t of list) if (t.ready && !sent.has(t)) { sent.add(t); if (!t.failed) renderer.initTexture(t); report(sent.size / list.length, `Carregando mapas dos planetas: ${sent.size} de ${list.length}`); break; }
      await breathe();
    }
  }

  /** Mapa de densidade, estrelas e nebulosas de uma galáxia. */
  async galaxy(g, name, report) {
    const c = censusOf(g), n = catalogOf(g); while (!c.prepare(12)) await breathe();
    while (!n.prepare(12)) { report(n.next / Math.max(1, n.total), `Gerando ${name}: ${n.next.toLocaleString('pt-BR')} de ${n.total.toLocaleString('pt-BR')} nebulosas`); await breathe(); }
    report(1, `Gerando ${name}`);
  }

  /** Desenha a cena com a nave já no destino até nada mais estar chegando. */
  async settle(ship, text, report, limit = 12000, time = 0) {
    const E = this.engine, end = performance.now() + limit; let calm = 0, most = 1;
    for (let i = 0; calm < 3 && performance.now() < end; i++) {
      this.check(); E.frame(ship, 0.05, time + i * 0.05); const left = E.pending(); most = Math.max(most, left); calm = left ? 0 : calm + 1; report(1 - left / most, text); await drained(E.renderer.getContext()); await breathe();
    }
  }
}
