// Estúdio: fotografa galáxias, estrelas, nebulosas e mundos para a ficha e para as listas, com os mesmos shaders do voo.
//
// Cada foto é desenhada em um alvo do tamanho exato do <canvas> que a recebe. Um alvo menor que o canvas faria a leitura sair dos
// limites, e a imagem voltaria preta, sem erro nenhum. O `album` guarda as prontas, para a lista não piscar ao ser refeita.
import * as THREE from 'three';
import { makeRng, hash } from '../core/rng.js';
import { describe } from '../universe/galaxy.js';
import { Body, starFrame, starRadius, starThumb } from './star-body.js';
import { Nucleus } from './nucleus.js';
import { diskFrame, dressHole, LENS } from './hole.js';

const PHOTO = 200; // a partir desta largura é foto de ficha, e não miniatura de lista
const V3 = (a) => new THREE.Vector3(...a), quatOf = (q) => new THREE.Quaternion(...q);
export const isPhoto = (canvas) => canvas.width > PHOTO;

/** Coloca a câmera em `dir`, na distância d do centro, olhando para ele. */
export function aim(cam, dir, up) { cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), up)); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); return cam; }

export class Studio {
  constructor(renderer) { this.renderer = renderer; this.targets = new Map(); this.album = new Map(); this.tries = new WeakMap(); }

  /** Alvo com o tamanho pedido. São poucos tamanhos: ficha, lista, contrato e foto. */
  target(W, H) {
    const key = `${W}x${H}`; let rt = this.targets.get(key); if (rt) { this.targets.delete(key); this.targets.set(key, rt); return rt; }
    if (this.targets.size >= 6) { const [k, old] = this.targets.entries().next().value; old.dispose(); this.targets.delete(k); }
    this.targets.set(key, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false })); return rt;
  }

  /**
   * Desenha a cena e copia o resultado para o canvas.
   * @param tone (luz, canal) -> 0..1
   * @param sky semente do fundo estrelado das fotos, ou null
   */
  shoot(scene, cam, canvas, tone, sky = null) {
    const W = canvas.width, H = canvas.height, rt = this.target(W, H), r = this.renderer, old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), auto = r.autoClear;
    r.autoClear = false; r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.setRenderTarget(old); r.setClearColor(col, al); r.autoClear = auto;
    const px = new Float32Array(W * H * 4), img = new ImageData(W, H), out = img.data; r.readRenderTargetPixels(rt, 0, 0, W, H, px); this.last = px;
    const lut = [0, 1, 2].map((k) => Float32Array.from({ length: 4097 }, (_, i) => 255 * Math.min(1, Math.max(0, tone((i / 512) ** 2 / 4, k))))); // tom em tabela: uma foto tem 300 mil pixels
    for (let y = 0; y < H; y++) for (let x = 0, i = (H - 1 - y) * W * 4, o = y * W * 4; x < W; x++, i += 4, o += 4) { for (let k = 0; k < 3; k++) { const v = px[i + k]; out[o + k] = lut[k][v > 0 ? Math.min(4096, Math.sqrt(v * 4) * 512 | 0) : 0]; } out[o + 3] = 255; }
    if (sky != null) { // pontos de fundo, só onde o objeto não cobre
      const rng = makeRng(hash(sky, 0x5c1)), n = Math.round(W * H / 2600);
      for (let j = 0; j < n; j++) { const x = 1 + Math.floor(rng() * (W - 2)), y = 1 + Math.floor(rng() * (H - 2)), a = rng() ** 5, warm = rng(), dot = (dx, dy, f) => { const i = ((H - 1 - y - dy) * W + x + dx) * 4, o = ((y + dy) * W + x + dx) * 4, free = Math.max(0, 1 - px[i + 3] - (px[i] + px[i + 1] + px[i + 2]) * 2); for (let k = 0; k < 3; k++) out[o + k] += 235 * f * free * (0.12 + 0.88 * a) * [0.85 + 0.15 * warm, 0.9, 1 - 0.2 * warm][k]; }; dot(0, 0, 1); if (a > 0.25) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(dx, dy, a * 0.5); }
    }
    canvas.getContext('2d').putImageData(img, 0, 0);
  }

  // ---- Álbum ----
  key(id, c) { return `${id}|${c.width}x${c.height}`; }
  /** Copia uma imagem pronta para o canvas. @returns verdadeiro se havia uma */
  recall(id, canvas) {
    const key = this.key(id, canvas), kept = this.album.get(key); if (!kept) return false;
    this.album.delete(key); this.album.set(key, kept); canvas.getContext('2d').drawImage(kept, 0, 0); return true;
  }
  keep(id, canvas) {
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); this.album.set(this.key(id, canvas), c);
    let photos = 0, minis = 0; for (const k of this.album.values()) isPhoto(k) ? photos++ : minis++;
    for (const [k, v] of this.album) { if (photos <= 12 && minis <= 400) break; if (isPhoto(v) ? photos > 12 : minis > 400) { this.album.delete(k); isPhoto(v) ? photos-- : minis--; } }
  }
  /** Uma imagem toda preta é falha de leitura, não retrato: nada do que o jogo fotografa é invisível. */
  blank(canvas) { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 24) return false; return true; }

  /**
   * Retrato de qualquer objeto do jogo.
   * @param paint (canvas) -> false enquanto falta algo: um mapa real a caminho ou um detalhe maior
   * @returns falso se é preciso chamar de novo em outro quadro
   */
  portrait(id, canvas, paint) {
    if (this.recall(id, canvas)) return true; if (paint(canvas) === false) return false;
    if (this.blank(canvas)) { const n = (this.tries.get(canvas) ?? 0) + 1; this.tries.set(canvas, n); return n > 5; } // tenta de novo e desiste sem guardar
    this.keep(id, canvas); return true;
  }

  // ---- Estrelas ----
  star(st, canvas) {
    if (st.s.kind === 'bh') return this.hole(st, canvas);
    if (!isPhoto(canvas)) return starThumb(st, canvas);
    const scene = this.stage ??= new THREE.Scene(), body = this.body ??= new Body(scene, 1), W = canvas.width, H = canvas.height, cam = this.lens ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = W / H;
    const axis = V3([0, 0, 1]).applyQuaternion(quatOf(starFrame(st))), side = V3(Math.abs(axis.z) < 0.9 ? [0, 0, 1] : [1, 0, 0]).cross(axis).normalize(), dir = side.multiplyScalar(Math.cos(0.3)).addScaledVector(axis, Math.sin(0.3)).normalize(); aim(cam, dir, axis);
    const D = starRadius(st) * ({ ns: 8.5, wr: 6, lbv: 5, wd: 3.6 }[st.s.kind] ?? 2.9); body.update(st, dir.toArray().map((x) => -x * D), D, cam, { px: H / 2 / Math.tan(Math.PI / 6), time: 40 });
    this.shoot(scene, cam, canvas, (x) => (1 - Math.exp(-x * 1.25)) ** 0.62, st.seed);
  }

  /** Buraco negro, visto pouco acima do plano do disco. */
  hole(st, canvas) {
    const m = this.dark ??= new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(LENS.uniforms), vertexShader: LENS.vertexShader, fragmentShader: LENS.fragmentShader, depthTest: false, depthWrite: false }), scene = this.pit ??= new THREE.Scene().add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), { frustumCulled: false })), cam = this.lens ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = canvas.width / canvas.height;
    const q = quatOf(diskFrame(st)), axis = V3([0, 0, 1]).applyQuaternion(q), dir = V3([Math.cos(0.17), 0, Math.sin(0.17)]).applyQuaternion(q), D = starRadius(st) * (st.s.acc ? 30 : 13); aim(cam, dir, axis);
    dressHole(m.uniforms, st, dir.toArray().map((x) => -x * D), cam, canvas.height / 2 / Math.tan(Math.PI / 6), 40); m.uniforms.uScene.value = 0; this.shoot(scene, cam, canvas, (x) => (1 - Math.exp(-x * 1.4)) ** 0.6);
  }

  /** Buraco negro do centro de uma galáxia, como na chegada da nave. */
  core(g, canvas) {
    const n = this.heart ??= new Nucleus(new THREE.Scene()), q = quatOf(g.quat), axis = V3([0, 0, 1]).applyQuaternion(q), dir = V3([Math.cos(0.19), 0, Math.sin(0.19)]).applyQuaternion(q), D = describe(g).bh.rs * 30;
    const cam = this.wide ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = canvas.width / canvas.height; aim(cam, dir, axis); n.dress(g, dir.toArray().map((x) => -x * D), cam, { px: canvas.height / 2 / Math.tan(Math.PI / 6), time: 40 });
    n.mat.uniforms.uFade.value = 1; n.mesh.visible = true; this.shoot(n.mesh.parent, cam, canvas, (x) => (1 - Math.exp(-x * 1.4)) ** 0.6);
  }

  // ---- Galáxias ----
  /** Galáxias reais aparecem como a Terra as vê; as geradas, inclinadas como na chegada da nave. */
  galaxy(g, canvas, galaxies) {
    if (!isPhoto(canvas)) return galaxies.thumbnail(g, canvas);
    const W = canvas.width, H = canvas.height, v = describe(g).visual, e = galaxies.create(g, 1024), u = e.mat.uniforms, scene = this.hall ??= new THREE.Scene(), view = g.over.view, TELE = view ? 4 : 1, tan = Math.tan(Math.PI / 6) / TELE;
    const cam = this.tele ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = W / H; cam.fov = Math.atan(tan) * 360 / Math.PI;
    const axis = V3([0, 0, 1]).applyQuaternion(quatOf(g.quat)), flat = V3([1, 0, 0]).applyQuaternion(quatOf(g.quat)), dir = view ? V3(view.dir).normalize() : flat.multiplyScalar(Math.cos(0.7)).addScaledVector(axis, Math.sin(0.7)); aim(cam, dir, view ? V3(view.up) : axis);
    const D = v.view * TELE, px = H / 2 / tan, ang = px / D; u.uCam.value.copy(dir).multiplyScalar(D).applyMatrix3(e.inv); u.uFade.value = 1; u.uGain.value = v.glow; u.uPx.value = px; u.uSteps.value = 44; u.uTime.value = 3;
    if (e.glare) { const r = u.uGlareR.value = Math.max(2, 95 / ang); u.uBox.value.set(Math.max(e.box.x, r * 1.02), Math.max(e.box.y, r * 1.02), Math.max(e.box.z, r * 1.02)); }
    scene.clear(); scene.add(e.mesh); this.shoot(scene, cam, canvas, (x) => (1 - Math.exp(-x * 1.5)) ** 0.62, g.seed); scene.clear(); e.mat.dispose(); e.rt?.dispose();
  }
}
