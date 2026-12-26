// A placa de vídeo: qual o navegador entregou ao jogo, quanto tempo ela gasta por quadro e quanta qualidade isso permite.
//
// O jogo desenha por WebGL 2, que já roda na placa. CUDA não existe dentro do navegador. O que pode dar errado é o navegador
// escolher a placa integrada, ou desenhar pelo processador quando a aceleração gráfica está desligada: `readGpu` descobre isso.

/** @returns {{name: string, kind: 'dedicated'|'integrated'|'software'|'unknown'}} a partir do texto que o navegador informa */
export function classifyGpu(raw = '') {
  const inner = /^ANGLE \((.*)\)$/s.exec(raw)?.[1], text = inner ? inner.split(/, (?=\S)/)[1] ?? inner : raw;
  const name = text.replace(/^Vulkan [\d.]+ \((.*)\)$/s, '$1').replace(/^ANGLE Metal Renderer: /, '').replace(/\(0x[0-9a-f]+\)/gi, '').replace(/Direct3D.*$|OpenGL.*$|\/PCIe.*$|\/SSE2.*$|, or similar$/g, '').replace(/\((TM|R)\)/gi, '').replace(/\s+/g, ' ').trim();
  const kind = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(raw) ? 'software'
    : /nvidia|geforce|quadro|\b[rg]tx\b|radeon (rx|pro)|\barc\b.*\b[ab]\d{3}/i.test(name) ? 'dedicated'
    : /intel|\buhd\b|\biris\b|radeon.*graphics|radeon (r\d|vega)|^amd radeon$/i.test(name) ? 'integrated' : 'unknown';
  return { name: name || 'não informada', kind };
}

/**
 * Placas dedicadas de entrada: as MX dos notebooks finos, as GT, as GTX mais simples e as Radeon de mesma força. Pouca memória e um décimo do fôlego
 * de uma placa de jogo. @returns o tipo de `classifyGpu`, ou 'entry'
 */
export const tierOf = ({ name, kind }) => (kind === 'dedicated' && /\bMX ?\d{3}|\bGT ?\d{3,4}|\bGTX ?(7[45]0|8[4-6]0|9[2-6]0M|950|1050)|RX ?(4[56]0|5[0-5]0|6[34]00)\b|Quadro [KMP]\d{3}\b|\bT[45]\d\d\b|\bA3\d0M/i.test(name) ? 'entry' : kind);

export function readGpu(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return classifyGpu(String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''));
}

/** Mede o tempo da placa por quadro sem travar: a resposta chega alguns quadros depois. Nem todo navegador oferece o cronômetro. */
export class GpuTimer {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.waiting = []; this.open = null; this.ms = null; this.turn = 0; }
  begin() {
    if (!this.ext || this.waiting.length > 3 || this.turn++ % 3) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.open = this.gl.createQuery());
  }
  end() {
    const { gl, ext } = this; if (!ext) return;
    if (this.open) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.waiting.push(this.open); this.open = null; }
    const q = this.waiting[0]; if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
    this.waiting.shift(); const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6, broken = gl.getParameter(ext.GPU_DISJOINT_EXT); gl.deleteQuery(q);
    if (!broken && ms > 0 && ms < 2000) this.ms = this.ms == null ? ms : this.ms + (ms - this.ms) * 0.12;
  }
}

/**
 * Lê pixels do alvo ligado agora, sem parar o jogo: o pedido entra na fila e a resposta chega alguns quadros depois. O equivalente do Three.js consulta
 * antes o formato aceito, e essa consulta espera a placa. Mesmo aqui a cópia final custa perto de um quadro quando a placa está cheia: leia pouco, e de uma vez.
 * @param type gl.FLOAT ou gl.UNSIGNED_BYTE, conforme o alvo @param out Float32Array ou Uint8Array com lugar para w × h × 4
 */
export function readLater(gl, w, h, type, out) {
  const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, out.byteLength, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, type, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = performance.now() + 15000; gl.flush();
  return new Promise((done, fail) => { const look = () => {
    const s = f && !gl.isContextLost() ? gl.clientWaitSync(f, 0, 0) : gl.WAIT_FAILED; if (s === gl.TIMEOUT_EXPIRED && performance.now() < end) return setTimeout(look, 8);
    gl.deleteSync(f); if (s === gl.WAIT_FAILED || s === gl.TIMEOUT_EXPIRED) { gl.deleteBuffer(b); return fail(new Error('a placa não respondeu')); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); done(out); }; setTimeout(look, 8); });
}

/** Degraus de qualidade: [resolução em relação à da tela, detalhe]. Acima de NATIVE sobra placa, e a imagem é calculada maior e reduzida. */
export const STEPS = [[0.45, 0.35], [0.55, 0.45], [0.67, 0.58], [0.82, 0.78], [1, 1], [1.2, 1], [1.41, 1]], NATIVE = 4;

/**
 * Decide a qualidade. Quadro lento não basta para culpar a placa: com o cronômetro, só ela trabalhando demais reduz a resolução.
 * Se a placa está folgada e o quadro atrasa, o gargalo é o processador, e o que diminui é o número de estrelas que ele escolhe.
 */
export class Governor {
  constructor() { this.step = NATIVE; this.cpu = 1; this.top = STEPS.length - 1; this.limit = 0; this.rest(); this.barred = new Map(); this.clock = 0; }
  /** Volta ao ponto de partida. @param top degrau mais alto permitido @param limit limite de quadros por segundo do jogador, ou 0 */
  restart(top = this.top, limit = this.limit) { this.top = top; this.limit = limit; this.step = Math.min(NATIVE, top); this.cpu = 1; this.barred.clear(); this.rest(0.5); }
  /** Esquece o passado recente: depois de carregar ou de voltar à aba, engasgos não contam. */
  rest(seconds = 1.5) { this.slow = this.late = this.calm = 0; this.pause = seconds; }
  get scale() { return STEPS[this.step][0]; }
  get detail() { return STEPS[this.step][1]; }

  /** @param dt segundos do quadro @param gpu milissegundos da placa, ou null sem cronômetro @returns verdadeiro se algo mudou */
  tick(dt, gpu = null) {
    this.clock += Math.min(dt, 1); if (dt > 0.2) { if (!(gpu > 60)) return false; dt = 0.2; } // acima disso é engasgo ou aba parada, a não ser que a placa confirme
    if (this.pause > 0) { this.pause -= dt; return false; }
    const slack = this.limit && this.limit < 50 ? 1 / (this.limit * 0.8) : 0, lagging = dt > (slack || 1 / 38), /* com limite de 30, um quadro de 33 ms é o esperado */ busy = gpu == null || gpu > 13;
    this.slow = lagging && busy ? this.slow + dt : Math.max(0, this.slow - dt * 2); this.late = lagging && !busy ? this.late + dt : Math.max(0, this.late - dt * 2);
    this.calm = lagging ? 0 : this.calm + (dt < (slack || 1 / 50) ? dt : 0);
    if (this.slow > 0.9 && this.step > 0) { const b = this.barred.get(this.step); this.barred.set(this.step, { until: this.clock + (b ? b.wait * 2 : 20), wait: b ? b.wait * 2 : 20 }); this.step = Math.max(0, this.step - (gpu > 34 ? 2 : 1)); this.rest(0.5); return true; } // placa muito acima do tempo: desce dois de uma vez
    if (this.late > 1.2 && this.cpu > 0.4) { this.cpu = Math.max(0.4, this.cpu * 0.75); this.rest(0.5); return true; }
    if (this.calm < 5) return false;
    if (this.cpu < 1) { this.cpu = Math.min(1, this.cpu / 0.75); this.calm = 0; return true; }
    const next = this.step + 1; if (next > this.top || this.clock < (this.barred.get(next)?.until ?? 0)) return false;
    const cost = gpu == null ? null : gpu * (STEPS[next][0] / this.scale) ** 2; // o custo acompanha o número de pixels
    if (next > NATIVE ? cost == null || cost > 6 : cost != null && cost > 11) return false;
    this.step = next; this.rest(0.5); return true;
  }
}
