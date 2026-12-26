// Fora da nave: a pé e no veículo. Tudo é medido em metros, no referencial do corpo, que gira: parado no chão, o jogador não se mexe.
// O chão é o da colisão da nave, com as pedras por cima. Sem Three.js nem DOM: a nave (ship.js) transforma o resultado em câmera.

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a + b·k + c·l + … */
const add = (a, ...r) => { let [x, y, z] = a; for (let i = 0; i < r.length; i += 2) { const v = r[i], k = r[i + 1]; x += v[0] * k; y += v[1] * k; z += v[2] * k; } return [x, y, z]; };
const level = (v, up) => unit(add(v, up, -dot(v, up))), spin = (v, axis, a) => { const c = Math.cos(a), s = Math.sin(a), w = cross(axis, v), k = dot(axis, v) * (1 - c); return [0, 1, 2].map((i) => v[i] * c + w[i] * s + axis[i] * k); };

export const TALL = 1.7;            // altura dos olhos
const WALK = 2.6, RUN = 6.5, STEP = 0.5, WADE = 1.15;         // m/s; degrau que uma pessoa sobe; até onde ela entra na água
const CRUISE = 13, DASH = 26, FORD = 0.7, CLIMB = 0.55;       // o mesmo para o veículo
export const WHEELS = [-1, 1].flatMap((x) => [-1.3, 0, 1.3].map((z) => [x * 0.98, z])), WHEEL = 0.42; // lugar (direita, frente) e raio das rodas
const REACH = 9, SEAT = 5;           // metros: até onde dá para entrar na nave e no veículo
/** Gravidade para andar. Onde quase não há, os propulsores do traje seguram o jogador no chão: sem eles, um passo em Fobos o poria em órbita. */
export const pull = (b) => Math.max(0.8, (b.gravity ?? 1) * 9.81);
/** Impulso do pulo, em m/s: o de uma pessoa na Terra, limitado a uns 5 metros de altura. */
export const leap = (g) => Math.min(3.1, Math.sqrt(2 * g * 5));
const FEET = [[-1.75, 1], [1.75, 1], [-1.9, -4.7], [1.9, -4.7]]; // pés da nave: direita e frente, a partir do piloto

export class Outing {
  /** @param b corpo @param eye olhos do piloto, em metros @param ahead para onde a nave aponta @param ground chão: stand(p) → { alt, up, normal, deep } */
  constructor(b, eye, ahead, ground) {
    this.b = b; const s = ground.stand(eye, false), up = s.up, base = add(eye, up, -s.alt), fwd = level(ahead, up), right = cross(fwd, up);
    const feet = FEET.map(([x, z]) => -ground.stand(add(base, right, x, fwd, z), false).alt), pitch = (feet[0] + feet[1] - feet[2] - feet[3]) / 2 / 5.7, roll = (feet[1] + feet[3] - feet[0] - feet[2]) / 2 / 3.65, k = Math.min(0.75, 0.3 / Math.max(1e-6, Math.hypot(pitch, roll)));
    const top = unit(add(up, fwd, -pitch * k, right, -roll * k)), f = level(fwd, top), r = cross(f, top); this.park = { eye, base, up: top, fwd: f, right: r, feet: feet.map((h, i) => clamp(h - k * (roll * FEET[i][0] + pitch * FEET[i][1]), -0.6, 0.6)) }; // o casco acompanha parte da ladeira; as pernas fazem o resto
    this.mode = 'foot'; this.pitch = -0.05; this.fwd = fwd; this.vel = [0, 0, 0]; this.rise = 0; this.air = false; this.lag = 0; this.stride = 0; this.speed = 0; this.view = 0; this.tilt = -0.16; this.idle = 9; this.far = 7; this.rover = null; this.wet = 0;
    this.p = this.spot(ground, base, fwd, up, [-1, -0.7, -1.4, -0.3, -1.9, 1], 4.6) ?? add(base, right, -4.6); const at = this.spot(ground, base, fwd, up, [1, 0.75, 1.3, 1.7, 0.4, -1.3], 6.6); if (at) this.rover = this.unload(at, fwd, ground);
    const q = ground.stand(this.p); this.p = add(this.p, q.up, -q.alt); this.fwd = level(add(this.fwd, right, -0.35), q.up); this.look(ground);
  }
  /** Lugar plano e livre em volta da nave. @param turns quartos de volta para a direita */
  spot(ground, base, fwd, up, turns, d) { for (const k of turns) { const dir = spin(fwd, up, -k * Math.PI / 2), p = add(base, dir, d), s = ground.stand(p); if (Math.abs(s.alt) < 2.2 && s.deep < 0.3 && dot(s.normal, s.up) > 0.78 && !s.stone) return add(p, s.up, -s.alt); } return null; }
  unload(p, fwd, ground) { const s = ground.stand(p), up = s.up; return { p: add(p, up, -s.alt), fwd: level(fwd, up), up, v: 0, rise: 0, air: false, roll: 0, steer: 0, hop: WHEELS.map(() => 0) }; }

  // ---- Entrar e sair ----
  get toShip() { return len(add(this.mode === 'rover' ? this.rover.p : this.p, this.park.base, -1)); }
  get toRover() { return this.rover ? len(add(this.p, this.rover.p, -1)) : Infinity; }
  /** O que a tecla faria agora: 'leave' sair do veículo, 'drive' entrar nele, 'board' entrar na nave, ou null. */
  get choice() { if (this.mode === 'rover') return Math.abs(this.rover.v) < 4 && !this.rover.air ? 'leave' : null; const r = this.toRover, s = this.toShip; return r < SEAT && r < s ? 'drive' : s < REACH ? 'board' : r < SEAT ? 'drive' : null; }
  act(ground) {
    const c = this.choice; if (c === 'drive') { this.mode = 'rover'; this.view = 0; this.tilt = -0.16; this.idle = 9; this.lag = 0; }
    else if (c === 'leave') { const r = this.rover; r.v = 0; r.steer = 0; this.mode = 'foot'; this.fwd = r.fwd; this.pitch = -0.05; const right = cross(r.fwd, r.up); this.p = null; for (const [x, z] of [[-1.9, 0], [1.9, 0], [0, -2.8], [0, 2.8]]) { const p = add(r.p, right, x, r.fwd, z), s = ground.stand(p); if (Math.abs(s.alt) < 1.2 && s.deep < WADE && !this.blocked(p, 0.4)) { this.p = add(p, s.up, -s.alt); break; } } this.p ??= add(r.p, r.up, 1); this.vel = [0, 0, 0]; this.rise = 0; this.air = false; this.lag = 0; }
    if (c && c !== 'board') this.look(ground); return c;
  }
  /** A nave e o veículo parado são obstáculos. */
  blocked(p, r) {
    const { base, fwd, up } = this.park, q = add(p, base, -1), z = clamp(dot(q, fwd), -6.4, 2.6), side = add(q, fwd, -z); if (Math.abs(dot(side, up)) < 4 && len(add(side, up, -dot(side, up))) < 1.55 + r) return true;
    if (this.mode === 'foot' && this.rover) { const v = this.rover, w = add(p, v.p, -1), h = dot(w, v.up); if (h < 1.3 && h > -1.5) { const a = clamp(dot(w, v.fwd), -1.2, 1.2), s = add(w, v.fwd, -a, v.up, -h); if (len(s) < 0.95 + r) return true; } } return false;
  }

  // ---- Quadro ----
  drag(dx, dy) { if (this.mode === 'foot') this.turn(-dx, -dy); else { this.view -= dx; this.tilt = clamp(this.tilt - dy, -1.2, 0.5); this.idle = 0; } }
  turn(yaw, pitch) { this.fwd = spin(this.fwd, this.up ?? this.park.up, yaw); this.pitch = clamp(this.pitch + pitch, -1.45, 1.45); }
  zoom(d) { if (this.mode === 'rover') this.far = clamp(this.far * Math.exp(-d * 1.4), 3.5, 18); }
  step(dt, input, ground) { const n = Math.max(1, Math.min(6, Math.ceil(dt / 0.018))); for (let i = 0; i < n; i++) if (this.mode === 'foot') this.walk(dt / n, input, ground); else this.drive(dt / n, input, ground); this.look(ground, dt); }

  walk(dt, input, ground) {
    const s = ground.stand(this.p), up = this.up = s.up, g = pull(this.b); this.turn(input.yaw * dt * 1.5, input.pitch * dt * 1.4); this.fwd = level(this.fwd, up); const right = cross(this.fwd, up), deep = this.wet = this.air ? 0 : clamp(s.deep, 0, 2);
    let wish = add([0, 0, 0], this.fwd, input.z, right, input.x); const w = len(wish); if (w > 0) wish = wish.map((x) => x / Math.max(1, w) * (input.boost ? RUN : WALK) * (1 - 0.55 * smooth(0.1, 1, deep)));
    this.vel = add(this.vel, up, -dot(this.vel, up)); this.vel = add(this.vel, add(wish, this.vel, -1), 1 - Math.exp(-dt * (this.air ? 1.2 : 11)));
    if (input.jump && !this.air && deep < 0.8) { this.air = true; this.rise = leap(g); }
    // Anda para onde der: se há um degrau alto, um barranco ou a nave no caminho, escorrega de lado
    const go = len(this.vel) * dt, from = s.alt; if (go > 1e-6) { let ok = false; for (const a of [0, 0.4, -0.4, 0.9, -0.9, 1.35, -1.35]) { const v = a ? spin(this.vel, up, a).map((x) => x * Math.cos(a)) : this.vel, p = add(this.p, v, dt), q = ground.stand(p), climb = from - q.alt; if (this.blocked(p, 0.35) && !this.blocked(this.p, 0.3) || q.deep > WADE && q.deep > s.deep || climb > STEP || climb > 0 && !q.stone && dot(q.normal, q.up) < 0.6 || q.stone && this.air && q.alt < -0.25) continue; this.p = p; if (a) this.vel = v; ok = true; break; } if (!ok) this.vel = [0, 0, 0]; }
    const q = ground.stand(this.p); if (this.air) { this.rise -= g * dt; const h = q.alt + this.rise * dt; if (h <= 0 && this.rise <= 0) { this.p = add(this.p, q.up, -q.alt); this.lag = clamp(this.lag - 0.05 * Math.min(4, -this.rise), -0.35, 0.6); this.air = false; this.rise = 0; } else this.p = add(this.p, q.up, this.rise * dt); }
    else if (q.alt > STEP + 0.1) { this.air = true; this.rise = 0; } else { this.lag = clamp(this.lag + q.alt, -0.7, 0.7); this.p = add(this.p, q.up, -q.alt); }
    this.lag *= Math.exp(-dt * 11); this.speed = len(this.vel); if (!this.air) this.stride += this.speed * dt;
  }

  drive(dt, input, ground) {
    const r = this.rover, s = ground.stand(r.p), up = this.up = s.up, g = pull(this.b), grip = clamp(g / 3, 0.35, 1); r.fwd = level(r.fwd, up); this.wet = clamp(s.deep, 0, 2);
    const want = input.z > 0 ? (input.boost ? DASH : CRUISE) * (1 - 0.6 * smooth(0.1, 0.6, this.wet)) : input.z < 0 ? -5 : 0, stop = input.jump || want * r.v < 0; if (!r.air) { const a = (input.jump ? 14 : stop ? 12 : want ? 6.5 : 2.2) * grip * dt, goal = input.jump ? 0 : want; r.v += clamp(goal - r.v, -a, a); const slope = dot(r.fwd, r.up); if (Math.abs(r.v) > 0.3 || Math.abs(slope) > 0.6) r.v += slope * g * dt * 0.55; }
    r.steer += (clamp(input.x, -1, 1) - r.steer) * (1 - Math.exp(-dt * 7)); if (!r.air) r.fwd = spin(r.fwd, up, -r.steer * 1.7 * clamp(r.v / 4, -1, 1) / (1 + Math.abs(r.v) / 13) * dt);
    const dir = Math.sign(r.v) || 1, right = cross(r.fwd, up), ahead = [0, -0.95, 0.95].map((x) => ground.stand(add(r.p, r.fwd, dir * 1.9 + r.v * dt, right, x))), nose = ahead.reduce((a, b) => (b.alt < a.alt ? b : a)), wall = s.alt - nose.alt; let next = add(r.p, r.fwd, r.v * dt); if (!r.air && (wall > CLIMB && (nose.stone || dot(nose.normal, nose.up) < 0.62) || nose.deep > FORD && nose.deep > s.deep) || this.blocked(add(next, r.fwd, dir * 1.4), 0.4)) { next = r.p; r.v *= -0.2; } // bate e volta um pouco
    const at = WHEELS.map(([x, z]) => -ground.stand(add(next, right, x, r.fwd, z)).alt), mean = at.reduce((a, b) => a + b, 0) / 6, pitch = (at[2] + at[5] - at[0] - at[3]) / 2 / 2.6, roll = (at[3] + at[4] + at[5] - at[0] - at[1] - at[2]) / 3 / 1.96, n = unit(add(up, r.fwd, -clamp(pitch, -1, 1), right, -clamp(roll, -0.8, 0.8)));
    r.rise -= g * dt; const fly = r.rise * dt; if (fly > mean + 0.015) { next = add(next, up, fly); r.air = true; } // o chão some embaixo das rodas: o veículo voa, e muito mais longe onde a gravidade é fraca
    else { const h = mean > 0 ? mean * (1 - Math.exp(-dt * 22)) : Math.max(mean, fly - 0.02); if (r.air) { this.lag = clamp(this.lag - 0.04 * Math.min(6, -r.rise), -0.4, 0.4); r.rise = 0; } r.air = false; next = add(next, up, h); const most = Math.abs(r.v) * 0.55; r.rise += (clamp(h / dt, -most, most) - r.rise) * (1 - Math.exp(-dt * 16)); }
    r.p = next; const k = r.air ? 0.4 : 10; r.up = unit(add(r.up, add(n, r.up, -1), 1 - Math.exp(-dt * k))); this.lag *= Math.exp(-dt * 7); r.roll = (r.roll + r.v * dt / WHEEL) % (Math.PI * 2);
    WHEELS.forEach(([x, z], i) => { const plane = pitch * z + roll * x + mean, h = r.air ? -0.16 : clamp(at[i] - plane, -0.2, 0.26); r.hop[i] += (h - r.hop[i]) * (1 - Math.exp(-dt * 18)); });
    this.idle += dt; const back = input.yaw || input.pitch; if (back) { this.view += input.yaw * dt * 1.6; this.tilt = clamp(this.tilt + input.pitch * dt, -1.2, 0.5); this.idle = 0; } if (this.idle > 1.4 && Math.abs(r.v) > 1.5) { const e = Math.exp(-dt * 1.8); this.view = Math.atan2(Math.sin(this.view), Math.cos(this.view)) * e; this.tilt = -0.16 + (this.tilt + 0.16) * e; }
    this.speed = Math.abs(r.v); this.p = r.p;
  }

  /** Põe a câmera: `eye`, `dir` e `top`, no referencial do corpo. */
  look(ground, dt = 0) {
    const up = this.up ??= this.park.up; if (this.mode === 'foot') { const c = Math.cos(this.pitch), sink = Math.min(this.wet, WADE) * 0.92, bob = this.air ? 0 : Math.sin(this.stride * 2.4) * 0.022 * Math.min(1, this.speed / 3); this.eye = add(this.p, up, TALL + this.lag + bob - sink); this.dir = add([0, 0, 0], this.fwd, c, up, Math.sin(this.pitch)); this.top = up; return; }
    const r = this.rover, k = dt ? 1 - Math.exp(-dt * 6) : 1; this.soft = this.soft && dt ? unit(add(this.soft, add(r.fwd, this.soft, -1), k)) : r.fwd; const f = spin(level(this.soft, up), up, this.view), dir = add([0, 0, 0], f, Math.cos(this.tilt), up, Math.sin(this.tilt)); let eye = add(r.p, up, 1.7 + this.lag, dir, -this.far); // a câmera segue o veículo com um pequeno atraso
    const s = ground.stand(eye), low = 0.7 - s.alt; this.push = Math.max(low, (this.push ?? 0) - dt * 3, 0); if (this.push > 0) eye = add(eye, up, this.push); this.eye = eye; this.dir = unit(add(r.p, up, 1.5 + this.lag * 0.5, eye, -1, dir, 1.5)); this.top = up;
  }

  // ---- Gravação: um acréscimo opcional ao que a nave já guarda ----
  save() { const r = this.rover, n = (v) => v.map((x) => +x.toFixed(4)); return { mode: this.mode, p: n(this.p), fwd: n(this.fwd), pitch: +this.pitch.toFixed(3), rover: r && { p: n(r.p), fwd: n(r.fwd) } }; }
  /** @returns este passeio, no ponto em que foi gravado */
  restore(s, ground) {
    const ok = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), close = (p) => len(add(p, this.park.base, -1)) < 2e5; if (s.rover && ok(s.rover.p) && ok(s.rover.fwd) && close(s.rover.p)) this.rover = this.unload(s.rover.p, s.rover.fwd, ground); if (!ok(s.p) || !ok(s.fwd) || !close(s.p)) return this;
    const q = ground.stand(s.p); this.p = add(s.p, q.up, -q.alt); this.up = q.up; this.fwd = level(s.fwd, q.up); this.pitch = Number.isFinite(s.pitch) ? clamp(s.pitch, -1.45, 1.45) : 0; if (s.mode === 'rover' && this.rover) { this.mode = 'rover'; this.p = this.rover.p; this.soft = null; } this.look(ground); return this;
  }
}
