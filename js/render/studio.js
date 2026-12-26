// Estúdio: fotografa galáxias, estrelas, nebulosas e mundos para a ficha e para as listas, com os mesmos shaders do voo.
//
// Cada foto é desenhada em um alvo do tamanho exato do <canvas> que a recebe. Um alvo menor que o canvas faria a leitura sair dos
// limites, e a imagem voltaria preta, sem erro nenhum. O `album` guarda as prontas, para a lista não piscar ao ser refeita.
//
// Nada aqui espera a placa. O jogo pede os pixels e os recebe alguns quadros depois: esperar por eles obrigaria a placa a terminar antes toda a
// cena que já estava na fila, e em um notebook cada miniatura congelava o jogo. As miniaturas dividem uma folha, e a folha é lida de uma vez.
import * as THREE from 'three';
import { makeRng, hash } from '../core/rng.js';
import { describe } from '../universe/galaxy.js';
import { Body, starFrame, starRadius, starThumb } from './star-body.js';
import { Nucleus } from './nucleus.js';
import { diskFrame, dressHole, LENS } from './hole.js';
import { readLater } from './gpu.js';

const FLY = 3, SHEET = 4, OPEN = 180; // folhas pedidas à placa ao mesmo tempo; miniaturas por lado de uma folha; milissegundos que ela espera por mais
const PHOTO = 200; // a partir desta largura é foto de ficha, e não miniatura de lista
const V3 = (a) => new THREE.Vector3(...a), quatOf = (q) => new THREE.Quaternion(...q);
export const isPhoto = (canvas) => canvas.width > PHOTO;

/** Coloca a câmera em `dir`, na distância d do centro, olhando para ele. */
export function aim(cam, dir, up) { cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), up)); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); return cam; }

/** Revelação de cada tipo de foto: (luz) -> 0..1. Ficam aqui, uma vez só, porque cada uma vira uma tabela de 4.097 valores. */
export const TONES = { star: (x) => (1 - Math.exp(-x * 1.25)) ** 0.62, hole: (x) => (1 - Math.exp(-x * 1.4)) ** 0.6, galaxy: (x) => (1 - Math.exp(-x * 1.5)) ** 0.62, nebula: (x) => (1 - Math.exp(-x * 1.5)) ** 0.8, world: (x) => (1 - Math.exp(-x * 1.55)) ** 0.48 };
const LUTS = new Map(), lutOf = (tone) => { let t = LUTS.get(tone); if (!t) LUTS.set(tone, t = Float32Array.from({ length: 4097 }, (_, i) => 255 * Math.min(1, Math.max(0, tone((i / 512) ** 2 / 4))))); return t; };
/** Uma imagem toda preta é falha de leitura, não retrato: nada do que o jogo fotografa é invisível. */
export const isBlank = (d) => { for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 24) return false; return true; };

/** Do que a placa calculou à imagem. @param px luz em RGBA, de baixo para cima @param sky semente do fundo estrelado, ou null @param veil brilho do fundo atrás do que é escuro, ou null @returns RGBA de 8 bits, de cima para baixo */
export function develop(px, W, H, tone, sky = null, veil = null, out = new Uint8ClampedArray(W * H * 4)) {
  const lut = lutOf(tone); // tom em tabela: uma foto tem 300 mil pixels
  for (let y = 0; y < H; y++) for (let x = 0, i = (H - 1 - y) * W * 4, o = y * W * 4; x < W; x++, i += 4, o += 4) { for (let k = 0; k < 3; k++) { const v = px[i + k]; out[o + k] = lut[v > 0 ? Math.min(4096, Math.sqrt(v * 4) * 512 | 0) : 0]; } out[o + 3] = 255; }
  if (sky != null) { // pontos de fundo, só onde o objeto não cobre
    const rng = makeRng(hash(sky, 0x5c1)), n = Math.round(W * H / 2600);
    for (let j = 0; j < n; j++) { const x = 1 + Math.floor(rng() * (W - 2)), y = 1 + Math.floor(rng() * (H - 2)), a = rng() ** 5, warm = rng(), dot = (dx, dy, f) => { const i = ((H - 1 - y - dy) * W + x + dx) * 4, o = ((y + dy) * W + x + dx) * 4, free = Math.max(0, 1 - px[i + 3] - (px[i] + px[i + 1] + px[i + 2]) * 2); for (let k = 0; k < 3; k++) out[o + k] += 235 * f * free * (0.12 + 0.88 * a) * [0.85 + 0.15 * warm, 0.9, 1 - 0.2 * warm][k]; }; dot(0, 0, 1); if (a > 0.25) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(dx, dy, a * 0.5); }
  }
  if (veil) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, free = 1 - Math.min(1, px[((H - 1 - y) * W + x) * 4 + 3]); for (let k = 0; k < 3; k++) out[o + k] += veil[k] * free; }
  return out;
}

export class Studio {
  constructor(renderer) { this.renderer = renderer; this.targets = new Map(); this.album = new Map(); this.tries = new Map(); this.flying = new Set(); this.shot = null; this.shots = 0; this.sheet = null; this.reading = 0; }

  /** Alvo com o tamanho pedido. São poucos tamanhos: ficha, lista, contrato e foto. */
  target(W, H) {
    const key = `${W}x${H}`; let rt = this.targets.get(key); if (rt) { this.targets.delete(key); this.targets.set(key, rt); return rt; }
    if (this.targets.size >= 6) { const [k, old] = this.targets.entries().next().value; old.dispose(); this.targets.delete(k); }
    this.targets.set(key, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false })); return rt;
  }

  /**
   * Um lugar para desenhar: um alvo só para a foto, ou um quadrado da folha, para a miniatura.
   * @param draw chamado já, com o lugar ligado e limpo @returns promessa com os pixels do lugar, RGBA em Float32Array, de baixo para cima
   */
  cell(W, H, draw) {
    const small = W === H && W <= PHOTO; if (small && this.sheet && this.sheet.S !== W) this.print(); // outro tamanho: a folha aberta vai como está
    const sheet = small ? this.sheet ??= { S: W, n: 0, rt: this.target(W * SHEET, W * SHEET), wait: [], timer: setTimeout(() => this.print(), OPEN) } : null, rt = sheet?.rt ?? this.target(W, H), x = sheet ? sheet.n % SHEET * W : 0, y = sheet ? Math.floor(sheet.n / SHEET) * W : 0;
    const r = this.renderer, old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), auto = r.autoClear; rt.viewport.set(x, y, W, H); rt.scissor.set(x, y, W, H); rt.scissorTest = true;
    r.autoClear = false; r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); draw(rt); let out;
    if (sheet) { out = new Promise((done, fail) => sheet.wait.push({ x, y, done, fail })); if (++sheet.n === SHEET * SHEET) this.print(); } else { r.setRenderTarget(rt); out = this.take(W, H); }
    r.setRenderTarget(old); r.setClearColor(col, al); r.autoClear = auto; return out;
  }
  take(W, H) { const gl = this.renderer.getContext(); this.reading++; return readLater(gl, W, H, gl.FLOAT, new Float32Array(W * H * 4)).finally(() => { this.reading--; }); }
  /** Fecha a folha aberta e pede a leitura dela. */
  print() {
    const { sheet } = this, r = this.renderer; if (!sheet) return; this.sheet = null; clearTimeout(sheet.timer); const { S, rt, wait, n } = sheet, W = S * SHEET, H = S * Math.ceil(n / SHEET), old = r.getRenderTarget(); r.setRenderTarget(rt);
    this.take(W, H).then((px) => { for (const { x, y, done } of wait) { const c = new Float32Array(S * S * 4); for (let j = 0; j < S; j++) c.set(px.subarray(((y + j) * W + x) * 4, ((y + j) * W + x + S) * 4), j * S * 4); done(c); } }, (e) => wait.forEach((w) => w.fail(e))); r.setRenderTarget(old);
  }

  /**
   * Desenha a cena agora e revela a foto no canvas quando os pixels chegarem.
   * @param tone uma das TONES
   * @param sky semente do fundo estrelado das fotos, ou null
   */
  shoot(scene, cam, canvas, tone, sky = null, veil = null) { const W = canvas.width, H = canvas.height; this.expose(canvas, this.cell(W, H, () => this.renderer.render(scene, cam)).then((px) => develop(px, W, H, tone, sky, veil))); }
  /** @param image promessa com os pixels prontos, RGBA de 8 bits. `portrait` a acompanha */
  expose(canvas, image) { this.shots++; this.shot = image.then((d) => { if (isBlank(d)) return false; canvas.getContext('2d').putImageData(new ImageData(d, canvas.width, canvas.height), 0, 0); return true; }).catch(() => false); }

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

  /**
   * Retrato de qualquer objeto do jogo. O canvas é pintado quando a foto chega.
   * @param paint (canvas) -> false enquanto falta algo: um mapa real a caminho ou um detalhe maior
   * @returns falso enquanto a foto não está pronta: chame de novo em outro quadro
   */
  portrait(id, canvas, paint) {
    const key = this.key(id, canvas); if (this.recall(id, canvas)) return true; if (this.tries.get(key) > 5) return true; // falhou demais: desiste
    if (this.flying.has(key) || this.reading >= FLY) return false;
    this.shot = null; const whole = paint(canvas) !== false, { shot } = this; this.shot = null; if (!shot) { if (whole) this.keep(id, canvas); return whole; } // desenhada sem a placa, ou ainda por desenhar
    const { flying } = this; flying.add(key); shot.then((good) => { flying.delete(key); if (flying !== this.flying) return; if (!good) this.tries.set(key, (this.tries.get(key) ?? 0) + 1); else if (whole) { this.tries.delete(key); this.keep(id, canvas); } }); return false;
  }
  /** Pinta o que der da lista em um quadro, sem pesar nele: uma foto da placa, ou poucos milissegundos das que o processador faz. @param list Set de canvas @param one (canvas) -> falso enquanto não está pronta */
  serve(list, one) {
    const from = this.shots, until = performance.now() + 3;
    for (const c of list) { if (!c.isConnected) { list.delete(c); continue; } if (this.flying.has(this.key(c.dataset.thumb, c))) continue; if (one(c) !== false) list.delete(c); if (this.shots !== from || performance.now() > until) break; }
  }
  /** O WebGL caiu e voltou: esquece os alvos e as fotos que estavam a caminho. As do álbum continuam boas. */
  revive() { for (const t of this.targets.values()) t.dispose(); this.targets.clear(); clearTimeout(this.sheet?.timer); this.sheet = null; this.flying = new Set(); this.tries.clear(); this.shot = null; }

  // ---- Estrelas ----
  star(st, canvas) {
    if (st.s.kind === 'bh') return this.hole(st, canvas);
    if (!isPhoto(canvas)) return starThumb(st, canvas);
    const scene = this.stage ??= new THREE.Scene(), body = this.body ??= new Body(scene, 1), W = canvas.width, H = canvas.height, cam = this.lens ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = W / H;
    const axis = V3([0, 0, 1]).applyQuaternion(quatOf(starFrame(st))), side = V3(Math.abs(axis.z) < 0.9 ? [0, 0, 1] : [1, 0, 0]).cross(axis).normalize(), dir = side.multiplyScalar(Math.cos(0.3)).addScaledVector(axis, Math.sin(0.3)).normalize(); aim(cam, dir, axis);
    const D = starRadius(st) * ({ ns: 8.5, wr: 6, lbv: 5, wd: 3.6 }[st.s.kind] ?? 2.9); body.update(st, dir.toArray().map((x) => -x * D), D, cam, { px: H / 2 / Math.tan(Math.PI / 6), time: 40 });
    this.shoot(scene, cam, canvas, TONES.star, st.seed);
  }

  /** Buraco negro, visto pouco acima do plano do disco. */
  hole(st, canvas) {
    const m = this.dark ??= new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(LENS.uniforms), vertexShader: LENS.vertexShader, fragmentShader: LENS.fragmentShader, depthTest: false, depthWrite: false }), scene = this.pit ??= new THREE.Scene().add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), { frustumCulled: false })), cam = this.lens ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = canvas.width / canvas.height;
    const q = quatOf(diskFrame(st)), axis = V3([0, 0, 1]).applyQuaternion(q), dir = V3([Math.cos(0.17), 0, Math.sin(0.17)]).applyQuaternion(q), D = starRadius(st) * (st.s.acc ? 30 : 13); aim(cam, dir, axis);
    dressHole(m.uniforms, st, dir.toArray().map((x) => -x * D), cam, canvas.height / 2 / Math.tan(Math.PI / 6), 40); m.uniforms.uScene.value = 0; this.shoot(scene, cam, canvas, TONES.hole);
  }

  /** Buraco negro do centro de uma galáxia, como na chegada da nave. */
  core(g, canvas) {
    const n = this.heart ??= new Nucleus(new THREE.Scene()), q = quatOf(g.quat), axis = V3([0, 0, 1]).applyQuaternion(q), dir = V3([Math.cos(0.19), 0, Math.sin(0.19)]).applyQuaternion(q), D = describe(g).bh.rs * 30;
    const cam = this.wide ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = canvas.width / canvas.height; aim(cam, dir, axis); n.dress(g, dir.toArray().map((x) => -x * D), cam, { px: canvas.height / 2 / Math.tan(Math.PI / 6), time: 40 });
    n.mat.uniforms.uFade.value = 1; n.mesh.visible = true; this.shoot(n.mesh.parent, cam, canvas, TONES.hole);
  }

  // ---- Galáxias ----
  /** Galáxias reais aparecem como a Terra as vê; as geradas, inclinadas como na chegada da nave. */
  galaxy(g, canvas, galaxies) {
    if (!isPhoto(canvas)) return galaxies.thumbnail(g, canvas, this);
    const W = canvas.width, H = canvas.height, v = describe(g).visual, e = galaxies.create(g, 1024), u = e.mat.uniforms, scene = this.hall ??= new THREE.Scene(), view = g.over.view, TELE = view ? 4 : 1, tan = Math.tan(Math.PI / 6) / TELE;
    const cam = this.tele ??= new THREE.PerspectiveCamera(60, 1, 0.1, 10); cam.aspect = W / H; cam.fov = Math.atan(tan) * 360 / Math.PI;
    const axis = V3([0, 0, 1]).applyQuaternion(quatOf(g.quat)), flat = V3([1, 0, 0]).applyQuaternion(quatOf(g.quat)), dir = view ? V3(view.dir).normalize() : flat.multiplyScalar(Math.cos(0.7)).addScaledVector(axis, Math.sin(0.7)); aim(cam, dir, view ? V3(view.up) : axis);
    const D = v.view * TELE, px = H / 2 / tan, ang = px / D; u.uCam.value.copy(dir).multiplyScalar(D).applyMatrix3(e.inv); u.uFade.value = 1; u.uGain.value = v.glow; u.uPx.value = px; u.uSteps.value = 44; u.uTime.value = 3;
    if (e.glare) { const r = u.uGlareR.value = Math.max(2, 95 / ang); u.uBox.value.set(Math.max(e.box.x, r * 1.02), Math.max(e.box.y, r * 1.02), Math.max(e.box.z, r * 1.02)); }
    scene.clear(); scene.add(e.mesh); this.shoot(scene, cam, canvas, TONES.galaxy, g.seed); scene.clear(); e.mat.dispose(); e.rt?.dispose();
  }
}
