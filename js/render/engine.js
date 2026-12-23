// Orquestra os passes de desenho e ajusta a resolução para manter a fluidez.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Field } from './field.js';
import { Galaxies } from './galaxies.js';
import { Nucleus } from './nucleus.js';

export class Engine {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // fica sempre na origem: o universo é que se move
    this.field = new Field(this.scene);
    this.galaxies = new Galaxies(this.renderer, this.scene);
    this.nucleus = new Nucleus(this.scene);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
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
    if (this.slow > 0.9 && this.scale > 0.45) { this.scale *= 0.82; this.slow = 0; this.failed = this.scale; this.resize(); }
    else if (this.calm > 12 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.15); this.calm = 0; this.resize(); }
  }

  /** @returns vizinhas ordenadas por distância, para a interface e a navegação */
  frame(ship, dt, time) {
    const cam = this.camera, fov = (this.w < this.h ? 75 : 60) * ship.zoom;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.quaternion.copy(ship.quat); cam.updateMatrixWorld(true);
    const px = this.h * this.dpr / (2 * Math.tan(cam.fov * Math.PI / 360)); // pixels por radiano
    this.field.update(ship.position(), ship.realSpeed, dt, px, this.dpr);
    const list = this.field.neighbours(ship.position());
    if (ship.focus && !list.includes(ship.focus)) list.push(ship.focus);
    const near = list.map((g) => { const rel = ship.vectorTo(g); return { g, rel, d: Math.hypot(rel[0], rel[1], rel[2]) }; });
    let first = null;
    for (const e of near) if (!first || e.d / e.g.R < first.d / first.g.R) first = e;
    const nucleus = this.nucleus.update(first, cam, { px, time });
    this.galaxies.update(near, { px, dpr: this.dpr, dt, time, nucleus });
    this.composer.render(dt);
    this.near = near; this.first = first;
    return first;
  }
}
