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
import { StarField, insideness } from './stars.js';
import { censusOf } from '../stellar/census.js';
import { StarBodies, starRadius } from './star-body.js';
import { Nebulae } from './nebulae.js';
import { Planets } from './planets.js';
import { STRETCH, Warp } from './warp.js';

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
    this.light = 1; this.star = null; // luz: a exposição cai quando uma estrela enche a tela
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.pass = new ShaderPass(STRETCH); this.pass.enabled = false; this.composer.addPass(this.pass); this.warp = new Warp(this);
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 0.7));
    const output = new OutputPass(); // granulado de meio tom: evita degraus visíveis nos halos quase pretos
    output.material.fragmentShader = output.material.fragmentShader.replace(/\}\s*$/, '  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;\n}');
    this.composer.addPass(output);
    this.maxDpr = Math.min(devicePixelRatio || 1, 1.5); this.scale = 1; this.slow = 0; this.calm = 0;
    this.resize(); addEventListener('resize', () => this.resize());
  }

  get dpr() { return this.maxDpr * this.scale; }

  resize() {
    this.w = innerWidth; this.h = innerHeight;
    this.camera.aspect = this.w / this.h;
    this.camera.fov = this.w < this.h ? 75 : 60;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.w, this.h, false);
    this.composer.setPixelRatio(this.dpr); this.composer.setSize(this.w, this.h);
  }

  /** Reduz a resolução interna se os quadros ficarem caros e recupera quando sobra folga. */
  adapt(dt) {
    if (dt > 0.2) return;
    if (dt > 1 / 38) { this.slow += dt; this.calm = 0; } else { this.slow = Math.max(0, this.slow - dt * 2); this.calm += dt < 1 / 55 ? dt : 0; }
    if (this.slow > 0.9 && this.scale > 0.45) { this.scale *= 0.82; this.slow = 0; this.nebulae.quality = Math.max(0.35, this.nebulae.quality * 0.75); this.stars.budget = Math.max(16000, this.stars.budget * 0.75); this.planets.quality = Math.max(0.3, this.planets.quality * 0.75); this.failed = this.scale; this.resize(); }
    else if (this.calm > 12 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.15); this.calm = 0; this.resize(); }
  }

  /** @returns vizinhas ordenadas por distância, para a interface e a navegação */
  frame(ship, dt, time, chosen = null) {
    const cam = this.camera, warp = this.warp.measure(ship.motion, dt, this.inside ?? 0), fov = (this.w < this.h ? 75 : 60) * ship.zoom * (1 + 0.24 * warp);   // o campo de visão se abre com a velocidade
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.quaternion.copy(ship.quat); cam.updateMatrixWorld(true);
    const px = this.h * this.dpr / (2 * Math.tan(cam.fov * Math.PI / 360)); // pixels por radiano
    this.field.update(ship.position(), ship.realSpeed, dt, px, this.dpr, this.light * (1 - 0.7 * (this.inside ?? 0)));
    const list = this.field.neighbours(ship.position());
    if (ship.focus && !list.includes(ship.focus)) list.push(ship.focus);
    const near = list.map((g) => { const rel = ship.vectorTo(g); return { g, rel, d: Math.hypot(rel[0], rel[1], rel[2]) }; });
    let first = null;
    for (const e of near) if (!first || e.d / e.g.R < first.d / first.g.R) first = e;
    // Interior da galáxia: o censo de estrelas e as que já aparecem como esferas
    if (ship.trip) censusOf(ship.trip.g.g ?? ship.trip.g).prepare(4); else if (first && first.d < first.g.R * 3) censusOf(first.g).prepare(2.5); // adianta o mapa da galáxia de destino
    const inside = this.inside = first ? insideness(first.d, first.g.R) : 0;
    this.stars.update(inside ? first.g : null, first?.rel.map((x) => -x), { px, dpr: this.dpr, dt, fade: inside, light: this.light });
    const see = (s) => { const rel = ship.vectorTo(s); return { s, rel, d: Math.hypot(rel[0], rel[1], rel[2]) }; };
    const wanted = new Set(inside ? this.stars.largest() : []); if (chosen?.star === true) wanted.add(chosen);
    this.star = inside && this.stars.near.length ? this.nearestStar(see) : null;
    // Sistema estelar: o da estrela mais próxima, ou o do corpo escolhido quando a nave já está chegando nele
    const target = ship.trip?.g?.body ? ship.trip.g : chosen?.body ? chosen : null, aim = target && see(target.star), host = this.host = inside ? (aim && !(this.star && this.star.d < aim.d) ? { ...aim, R: starRadius(aim.s) } : this.star) : null; if (host) wanted.add(host.s);
    const size = (e) => e.s.s.R / e.d, bodies = [...wanted].map(see).sort((a, b) => size(b) - size(a)).slice(0, 2);
    const big = this.bodies.update(bodies, cam, { px, time }) / (this.h * this.dpr * 0.5);
    const worlds = this.planets.update(host, cam, { px, dpr: this.dpr, dt, time, light: this.light, ref: this.stars.mat.uniforms.uRef.value, selected: chosen?.body ? chosen : null, trip: !!ship.trip });
    const stack = [...this.bodies.pool.filter((b) => b.mesh.visible), ...worlds].sort((a, b) => b.d - a.d); stack.forEach((e, i) => { e.mesh.renderOrder = 1100 + i; }); // o mais distante é pintado antes
    this.light += ((1 / (1 + 2.6 * Math.min(1.5, big) + 0.7 * Math.min(1, this.planets.size / (this.h * this.dpr * 0.5)))) - this.light) * Math.min(1, dt * 4);
    this.nebulae.update(inside ? first.g : null, first?.rel.map((x) => -x), (n) => ship.vectorTo(n), chosen?.neb ? chosen : null, cam, { px, dpr: this.dpr, dt, time, fade: inside, light: this.light, ref: this.stars.mat.uniforms.uRef.value, w: this.w, h: this.h });
    const nucleus = this.nucleus.update(first, cam, { px, time });
    this.galaxies.update(near, { px, dpr: this.dpr, dt, time, nucleus, inside, light: this.light });
    this.warp.draw(ship.motion, cam, this.w, this.h);
    this.composer.render(dt);
    this.near = near; this.first = first;
    return first;
  }

  nearestStar(see) { const n = this.stars.nearest(); return n && { ...see(n.s), R: n.R }; }
}
