// Orquestra os passes de desenho e ajusta a resolução para manter a fluidez.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Field } from './field.js';
import { Galaxies } from './galaxies.js';
import { Nucleus } from './nucleus.js';
import { StarField, haloness, insideness } from './stars.js';
import { censusOf, reachOf } from '../stellar/census.js';
import { StarBodies, starRadius } from './star-body.js';
import { Nebulae } from './nebulae.js';
import { Planets } from './planets.js';
import { GpuTimer, Governor, NATIVE, STEPS, readGpu, tierOf } from './gpu.js';
import { Studio } from './studio.js';
import { dressHole, LENS, lensed } from './hole.js';
import { leadOf, pairOf } from '../stellar/binary.js';
import { systemOf } from '../planet/system.js';
import { slowFor } from '../flight/throttle.js';
import { STRETCH, Warp } from './warp.js';
import { DETAIL } from '../game/settings.js';

const GLOW = 0.32, MOST = 34e6; // força do brilho; pixels que a imagem pode ter, pouco mais que 8K

export class Engine {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // fica sempre na origem: o universo é que se move
    this.field = new Field(this.scene);
    this.galaxies = new Galaxies(this.renderer, this.scene);
    this.stars = new StarField(this.scene);
    this.nebulae = new Nebulae(this.renderer, this.scene);
    this.nucleus = new Nucleus(this.scene);
    this.bodies = new StarBodies(this.scene);
    this.planets = new Planets(this.renderer, this.scene);
    this.studio = new Studio(this.renderer);
    this.light = 1; this.star = null; // luz: a exposição cai quando uma estrela enche a tela
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.lens = new ShaderPass(LENS); this.lens.enabled = false; this.composer.addPass(this.lens); // luz curvada por um buraco negro estelar próximo
    this.pass = new ShaderPass(STRETCH); this.pass.enabled = false; this.composer.addPass(this.pass); this.warp = new Warp(this);
    this.composer.addPass(this.glow = new UnrealBloomPass(new THREE.Vector2(256, 256), GLOW, 0.5, 0.45)); this.glow.highPassUniforms.smoothWidth.value = 0.5; // o brilho entra aos poucos, de 0,45 a 0,95 de luz: com um limite seco, o céu do poente ganhava uma mancha de borda dura
    const output = new OutputPass(); // granulado de meio tom: evita degraus visíveis nos halos quase pretos
    output.material.fragmentShader = output.material.fragmentShader.replace(/\}\s*$/, '  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;\n}');
    this.composer.addPass(output);
    this.look = null; this.fov = 60; this.scale = 1; this.governor = new Governor(); const gl = this.renderer.getContext(); this.side = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE); this.gpu = readGpu(gl); this.tier = tierOf(this.gpu); this.timer = new GpuTimer(gl);
    this.resize(); addEventListener('resize', () => this.resize());
  }

  /** Pixels calculados por pixel de CSS: 100% é a resolução da tela, até 1,5. O que passa disso é escolha do jogador. */
  get dpr() { const { w, h } = this; return Math.max(0.2, Math.min(this.maxDpr * this.scale * this.governor.scale, this.side / Math.max(w, h), Math.sqrt(MOST / (w * h)))); }
  get wide() { return this.fov + (this.w < this.h ? 15 : 0); }

  /** Aplica as opções gráficas do jogador. @param s dados de Settings @param keys o que mudou */
  tune(s, keys) {
    const has = (...k) => k.some((x) => keys.includes(x)); this.look = s; this.fov = s.fov; this.warp.off = !s.warp; this.glow.enabled = s.glow !== 'off'; this.glow.strength = GLOW * DETAIL.glow[s.glow];
    const v = DETAIL.volumes[s.volumes]; this.galaxies.steps = v.steps; this.galaxies.pool = v.pool; this.nebulae.size = v.size; this.planets.rocky = { low: 0.5, ultra: 2 }[s.planets] ?? 1;
    if (has('scale', 'auto', 'fps', 'stars', 'volumes', 'planets')) { this.scale = s.scale / 100; this.governor.restart(s.scale >= 100 && !['entry', 'integrated', 'software'].includes(this.tier) ? STEPS.length - 1 : NATIVE, s.fps); /* imagem maior que a tela, só com placa de sobra */ this.tight = false; }
    if (has('stars') && this.stars.state) this.stars.state.done = false; // refaz o céu com a nova cota
    if (has('planets')) this.planets.system = null; // e os cinturões do sistema em volta
    this.share(); if (has('scale', 'auto', 'fps', 'stars', 'volumes', 'planets', 'fov')) this.resize();
  }
  /** Detalhe de cada parte: a opção do jogador vezes o que o ajuste automático permite. */
  share() {
    this.tight ||= this.governor.step < NATIVE; this.galaxies.soft = this.tight || ['low', 'mid'].includes(this.look?.volumes); // quem já ficou sem folga uma vez não volta atrás: seria um vaivém
    const { governor: q, look: s } = this, base = DETAIL.stars[s?.stars ?? 'high']; this.nebulae.quality = q.detail * DETAIL.volumes[s?.volumes ?? 'high'].steps; this.planets.quality = this.planets.terrain.quality = q.detail * DETAIL.planets[s?.planets ?? 'high']; const clouds = this.planets.terrain.clouds; clouds.quality = clouds.steps = q.detail * DETAIL.volumes[s?.volumes ?? 'high'].steps;
    this.stars.budget = Math.max(Math.min(26000, base), base * q.detail * q.cpu);
  }

  resize() {
    this.w = innerWidth; this.h = innerHeight; this.maxDpr = Math.min(devicePixelRatio || 1, 1.5);
    this.camera.aspect = this.w / this.h;
    this.camera.fov = this.wide;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.w, this.h, false);
    this.composer.setPixelRatio(this.dpr); this.composer.setSize(this.w, this.h);
  }

  /** Ajusta resolução e detalhe à folga da placa e do processador. */
  adapt(dt) {
    const { governor: q, timer } = this; this.planets.pace = timer.ms != null && timer.ms < 5 ? 4 : timer.ms != null && timer.ms < 9 ? 2 : 1;
    if (this.look?.auto === false || !q.tick(dt, timer.ms)) return;
    this.share(); this.resize();
  }

  /**
   * O navegador derrubou o WebGL e o devolveu. O Three.js reenvia sozinho shaders, malhas e texturas que vieram de arquivos ou do processador;
   * o que a própria placa desenhou (mapas de galáxias e planetas, ruído das nuvens, sombras) voltou vazio e é refeito aqui.
   */
  revive() { this.timer = new GpuTimer(this.renderer.getContext()); this.galaxies.revive(); this.planets.revive(); this.studio.revive(); this.governor.restart(); this.share(); this.resize(); }
  get lost() { return this.renderer.getContext().isContextLost(); }

  /** Quanto falta chegar à cena: níveis de galáxias, estrelas, nebulosas e mapas de planetas. */
  pending() {
    const inside = this.inside > 0.001;
    return this.field.levels.filter((l) => !l.center || l.alpha < 0.9).length + ((inside || this.outer > 0.001) && !this.stars.state?.done ? 1 : 0) + (inside && !this.nebulae.filled ? 1 : 0) + (this.galaxies.stars && !this.galaxies.stars.points ? 1 : 0) + this.planets.pending;
  }

  /** @returns vizinhas ordenadas por distância, para a interface e a navegação */
  frame(ship, dt, time, chosen = null) {
    this.timer.begin();
    this.planets.turn(time, ship); const cam = this.camera, warp = this.warp.measure(ship.motion, dt, Math.max(this.inside ?? 0, this.outer ?? 0)), fov = this.wide * ship.zoom * (1 + 0.24 * warp);   // o campo de visão se abre com a velocidade
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.quaternion.copy(ship.quat); cam.updateMatrixWorld(true);
    const px = this.h * this.dpr / (2 * Math.tan(cam.fov * Math.PI / 360)); // pixels por radiano
    this.field.update(ship.position(), ship.realSpeed, dt, px, this.dpr, this.light * (1 - (this.inside ?? 0)));
    const list = this.field.neighbours(ship.position());
    if (ship.focus && !list.includes(ship.focus)) list.push(ship.focus);
    const near = list.map((g) => { const rel = ship.vectorTo(g); return { g, rel, d: Math.hypot(rel[0], rel[1], rel[2]) }; });
    let first = null;
    for (const e of near) if (!first || e.d / e.g.R < first.d / first.g.R) first = e;
    // Interior da galáxia: o censo de estrelas e as que já aparecem como esferas
    if (ship.trip) censusOf(ship.trip.g.g ?? ship.trip.g).prepare(4); else if (first && first.d < first.g.R * Math.max(3, reachOf(first.g))) censusOf(first.g).prepare(2.5); // adianta o mapa da galáxia de destino
    const inside = this.inside = first ? insideness(first.d, first.g.R) : 0, outer = this.outer = first ? haloness(first.d, first.g) : 0, among = inside > 0 || outer > 0; // no disco, ou entre as estrelas do halo
    this.stars.update(among ? first.g : null, first?.rel.map((x) => -x), { px, dpr: this.dpr, dt, fade: inside, light: this.light, camera: cam, outer, clouds: this.nebulae.near });
    const see = (s) => { const rel = ship.vectorTo(s); return { s, rel, d: Math.hypot(rel[0], rel[1], rel[2]) }; };
    const wanted = new Set(among ? this.stars.largest() : []); if (chosen?.star === true) wanted.add(chosen);
    this.star = among && this.stars.near.length ? this.nearestStar(see) : null;
    // Sistema estelar: o da estrela mais próxima, ou o do corpo escolhido quando a nave já está chegando nele
    const target = ship.trip?.g?.body ? ship.trip.g : chosen?.body ? chosen : null, aim = target && see(target.star), main = this.star && (leadOf(this.star.s) === this.star.s ? this.star : see(leadOf(this.star.s))), chase = aim && !(this.star && this.star.d < aim.d);
    // Um sistema só se abre para quem vai devagar, já entrou nele ou o escolheu. Em alta velocidade a nave passa por ele como por qualquer estrela
    const own = ship.trip?.g ?? chosen, goalStar = own?.body ? own.star : own?.star === true ? own : null, next = main ? this.stars.beyond(main.s.id) : Infinity, open = !!main && (ship.guest === main.s.id || (goalStar && leadOf(goalStar).id === main.s.id) || slowFor(ship.realSpeed, next * (this.planets.system?.star.id === main.s.id ? 1 : 0.5)));
    if (this.star) { const sys = open ? systemOf(main.s) : null; Object.assign(this.star, { lead: main.s.id, next, reach: sys?.alive ? sys.radius : 0 }); }
    const host = this.host = among ? (chase ? { ...aim, R: starRadius(aim.s) } : open ? main : null) : null; if (host) { wanted.add(host.s); const p = pairOf(host.s); if (p) wanted.add(p.a).add(p.b); }
    const size = (e) => e.s.s.R / e.d, bodies = [...wanted].map(see).sort((a, b) => size(b) - size(a)), pit = bodies.find((e) => e.s.s.kind === 'bh' && lensed(e.s, e.d, px)); bodies.splice(0, 99, ...bodies.filter((e) => e.s.s.kind !== 'bh').slice(0, 3));
    this.lens.enabled = !!pit; if (pit) dressHole(this.lens.uniforms, pit.s, pit.rel, cam, px, time);
    const big = this.bodies.update(bodies, cam, { px, time }) / (this.h * this.dpr * 0.5);
    const worlds = this.planets.update(host, cam, { px, dpr: this.dpr, dt, time, light: this.light, ref: this.stars.mat.uniforms.uRef.value, selected: chosen?.body ? chosen : null, trip: !!ship.trip, ship, w: Math.round(this.w * this.dpr), h: Math.round(this.h * this.dpr) });
    const stack = [...this.bodies.pool.filter((b) => b.mesh.visible), ...worlds].sort((a, b) => b.d - a.d); stack.forEach((e, i) => { e.mesh.renderOrder = 1100 + i; }); // o mais distante é pintado antes
    for (const b of this.bodies.pool) if (b.mesh.visible) b.mat.uniforms.uAir.value.set(...this.planets.through(b.rel));
    this.light += (((1 - (worlds.length ? this.planets.glare : 0)) / (1 + 2.6 * Math.min(1.5, big) + 0.7 * Math.min(1, this.planets.size / (this.h * this.dpr * 0.5)))) - this.light) * Math.min(1, dt * 4);
    this.nebulae.update(inside ? first.g : null, first?.rel.map((x) => -x), (n) => ship.vectorTo(n), chosen?.neb ? chosen : null, cam, { px, dpr: this.dpr, dt, time, fade: inside, light: this.light, ref: this.stars.mat.uniforms.uRef.value, w: this.w, h: this.h });
    const nucleus = this.nucleus.update(first, cam, { px, time });
    const goal = this.goal ?? (ship.trip && !ship.trip.g.star && !ship.trip.g.neb && !ship.trip.g.body ? ship.trip.g : null);
    this.galaxies.update(near, { px, dpr: this.dpr, dt, time, nucleus, inside, light: this.light, goal, cam, wide: this.w * this.dpr, high: this.h * this.dpr }); this.galaxies.light(goal, goal && ship.vectorTo(goal), { px, dpr: this.dpr, light: this.light });
    this.warp.draw(ship.motion, cam, this.w, this.h, near, inside ? this.nebulae.near : []);
    this.composer.render(dt);
    this.timer.end();
    this.near = near; this.first = first;
    return first;
  }

  /** Estrela que domina a vista: a mais próxima ou, com a nave fora do domínio dela, a que ocupa mais céu. Só para os textos: o voo usa `star`. */
  get sight() {
    const { star, bodies } = this; if (!star || star.d < star.R * 400) return star; let top = null;
    for (const b of bodies.pool) if (b.mesh.visible && b.star && (!top || b.star.R / b.d > top.R / top.d)) top = { s: b.star, R: starRadius(b.star), d: b.d, rel: b.rel };
    return top && top.R / top.d > 0.02 ? top : star;
  }
  nearestStar(see) { const n = this.stars.nearest(); return n && { ...see(n.s), R: starRadius(n.s) }; }
}
