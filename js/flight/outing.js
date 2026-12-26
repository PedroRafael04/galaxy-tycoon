// Fora da nave: a pé e no veículo. Tudo é medido em metros, no referencial do corpo, que gira: parado no chão, o jogador não se mexe.
// O chão é o da colisão da nave, com as pedras por cima. Sem Three.js nem DOM: a nave (ship.js) transforma o resultado em câmera.

import { BODY, bumps, deck, gap, inside, KEEL, LEGS, lower, PILOT, plumb, RAMP, roof, settle, TRACK, AXLE, WHEEL, WHEELS } from './hull.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a + b·k + c·l + … */
const add = (a, ...r) => { let [x, y, z] = a; for (let i = 0; i < r.length; i += 2) { const v = r[i], k = r[i + 1]; x += v[0] * k; y += v[1] * k; z += v[2] * k; } return [x, y, z]; };
const level = (v, up) => unit(add(v, up, -dot(v, up))), spin = (v, axis, a) => { const c = Math.cos(a), s = Math.sin(a), w = cross(axis, v), k = dot(axis, v) * (1 - c); return [0, 1, 2].map((i) => v[i] * c + w[i] * s + axis[i] * k); };

export const TALL = 1.7;            // altura dos olhos
const WALK = 2.6, RUN = 6.5, STEP = 0.5, WADE = 1.15;         // m/s; degrau que uma pessoa sobe; até onde ela entra na água
const CRUISE = 13, DASH = 26, FORD = 1.1, CLIMB = 0.85;       // o mesmo para o veículo
const REACH = 6, SEAT = 2.5;         // metros: até onde dá para entrar na nave e no veículo, contados do casco e da lataria
const HEAD = 1.95;                   // altura do capacete
/** Lugares para sair da nave, a pé e com o veículo: [direita, frente], do preferido ao último. A rampa desce na popa. */
const DOORS = [[0, -32], [3, -35], [-3, -35], [0, -38], [24, -14], [-24, -14], [15, 10], [-15, 10], [0, 36]], BAYS = [[9.5, -37], [-9.5, -37], [10, -43], [-10, -43], [28, -20], [-28, -20], [18, 6], [-18, 6], [0, 40], [30, -42], [-30, -42], [40, 8], [-40, 8]];
/** Gravidade para andar. Onde quase não há, os propulsores do traje seguram o jogador no chão: sem eles, um passo em Fobos o poria em órbita. */
export const pull = (b) => Math.max(0.8, (b.gravity ?? 1) * 9.81);
/** Impulso do pulo, em m/s: o de uma pessoa na Terra, limitado a uns 5 metros de altura. */
export const leap = (g) => Math.min(3.1, Math.sqrt(2 * g * 5));

export class Outing {
  /** @param b corpo @param eye olhos do piloto, em metros @param ahead para onde a nave aponta @param ground chão: stand(p) → { alt, up, normal, deep } */
  constructor(b, eye, ahead, ground) {
    this.b = b; const s = ground.stand(eye, false), up = s.up, base = add(eye, up, -s.alt), fwd = level(ahead, up), right = cross(fwd, up);
    const mid = add(base, fwd, -PILOT), h = (list) => list.map(([x, z]) => plumb(ground, add(mid, right, x, fwd, z), up)), { pitch, roll, lift, feet } = settle(h(LEGS), h(KEEL)); // o casco acompanha parte da ladeira; as pernas fazem o resto
    const top = unit(add(up, fwd, -pitch, right, -roll)), f = level(fwd, top), r = cross(f, top), at = add(mid, up, lift); this.park = { eye, base: at, up: top, fwd: f, right: r, feet, ramp: lower((z) => plumb(ground, add(at, f, z), top)) };
    this.mode = 'foot'; this.pitch = -0.05; this.fwd = fwd; this.vel = [0, 0, 0]; this.rise = 0; this.air = false; this.lag = 0; this.stride = 0; this.speed = 0; this.view = 0; this.tilt = -0.2; this.idle = 9; this.far = 13; this.rover = null; this.wet = 0;
    this.p = this.spot(ground, DOORS) ?? add(at, r, DOORS[0][0], f, DOORS[0][1]); this.rover = this.garage(ground);
    const q = ground.stand(this.p); this.p = add(this.p, q.up, -q.alt); this.fwd = level(add(this.rover ? unit(add(this.rover.p, this.p, -1)) : f.map((x) => -x), f, -0.9), q.up); this.look(ground); // sai pela rampa, com o veículo à vista
  }
  /** Um ponto na planta da nave: [direita, altura, frente]. */
  local(p) { const { base, right, up, fwd } = this.park, q = add(p, base, -1); return [dot(q, right), dot(q, up), dot(q, fwd)]; }
  /** Lugar plano e livre, entre os da lista. @param room metros livres em volta */
  spot(ground, list, room = 0) {
    const { base, right, fwd } = this.park; for (const [x, z] of list) { const p = add(base, right, x, fwd, z), s = ground.stand(p); if (Math.abs(s.alt) > 24 || s.deep > 0.3 || dot(s.normal, s.up) < 0.8 || s.stone) continue;
      if (room && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const q = ground.stand(add(p, right, a * room, fwd, b * room)); return q.stone || q.deep > 0.3 || Math.abs(q.alt - s.alt) > 1.4; })) continue; return add(p, s.up, -s.alt); } return null;
  }
  /** O veículo, de lado para a nave e com a porta virada para a rampa. */
  garage(ground) { const p = this.spot(ground, BAYS, 3) ?? this.spot(ground, BAYS); return p && this.unload(p, this.park.right.map((x) => x * (dot(add(p, this.park.base, -1), this.park.right) < -1 ? -1 : 1)), ground); }
  unload(p, fwd, ground) { const s = ground.stand(p), up = s.up; return { p: add(p, up, -s.alt), fwd: level(fwd, up), up, v: 0, rise: 0, air: false, roll: 0, steer: 0, hop: WHEELS.map(() => 0) }; }

  // ---- Entrar e sair ----
  /** Distância até o casco, na planta. Zero embaixo dele. */
  get toShip() { const [x, y, z] = this.local(this.p), d = gap(x, z); return Math.abs(y) > 40 ? Math.hypot(d, y) : d; }
  /** Distância até a lataria do veículo. */
  get toRover() { if (!this.rover) return Infinity; const [x, y, z] = this.beside(this.p); return Math.hypot(Math.max(0, Math.abs(x) - BODY.side), Math.max(0, Math.abs(z) - BODY.long), Math.max(0, Math.abs(y) - BODY.tall)); }
  /** Um ponto na planta do veículo: [direita, altura, frente]. */
  beside(p) { const r = this.rover, q = add(p, r.p, -1); return [dot(q, unit(cross(r.fwd, r.up))), dot(q, r.up), dot(q, r.fwd)]; }
  /** O que a tecla faria agora: 'leave' sair do veículo, 'drive' entrar nele, 'board' entrar na nave, ou null. */
  get choice() { if (this.mode === 'rover') return Math.abs(this.rover.v) < 4 && !this.rover.air ? 'leave' : null; return this.toRover < SEAT ? 'drive' : this.toShip < REACH ? 'board' : null; }
  act(ground) {
    const c = this.choice; if (c === 'drive') { this.mode = 'rover'; this.view = 0; this.tilt = -0.2; this.idle = 9; this.lag = 0; this.soft = this.room = null; }
    else if (c === 'leave') { const r = this.rover; r.v = 0; r.steer = 0; this.mode = 'foot'; this.fwd = r.fwd; this.pitch = -0.05; const right = cross(r.fwd, r.up); this.p = null; for (const [x, z] of [[-3, 1.2], [3, 1.2], [-3, -2], [3, -2], [0, -5.2], [0, 5.2]]) { const p = add(r.p, right, x, r.fwd, z), s = ground.stand(p); if (Math.abs(s.alt) < 1.8 && s.deep < WADE && !this.blocked(add(p, s.up, -s.alt), 0.4)) { this.p = add(p, s.up, -s.alt); break; } } this.p ??= add(r.p, right, -3); /* pela porta, que fica à esquerda */ this.vel = [0, 0, 0]; this.rise = 0; this.air = false; this.lag = 0; }
    if (c && c !== 'board') this.look(ground); return c;
  }
  /** A nave e o veículo parado são obstáculos. A pé, passa-se por baixo do casco; o veículo não cabe ali. */
  blocked(p, r) {
    const [x, y, z] = this.local(p); if (this.mode === 'rover') return Math.abs(y) < 14 && gap(x, z) < r; if (bumps(x, y, z, r)) return true;
    if (this.rover) { const [a, h, b] = this.beside(p); if (h < BODY.tall && h > -2.5 && Math.abs(a) < BODY.side + r && Math.abs(b) < BODY.long + r) return true; } return false;
  }
  /** Chão para quem está a pé: a rampa da nave também é piso. */
  floor(p, ground) {
    const s = ground.stand(p), [x, y, z] = this.local(p), h = deck(x, z, this.park.ramp); if (h === null || h - y > HEAD + RAMP.thick) return s; // passa por baixo dela
    return y - h < s.alt ? { ...s, alt: y - h, normal: s.up, deep: 0, stone: true } : s;
  }

  // ---- Quadro ----
  drag(dx, dy) { if (this.mode === 'foot') this.turn(-dx, -dy); else { this.view -= dx; this.tilt = clamp(this.tilt - dy, -1.2, 0.5); this.idle = 0; } }
  turn(yaw, pitch) { this.fwd = spin(this.fwd, this.up ?? this.park.up, yaw); this.pitch = clamp(this.pitch + pitch, -1.45, 1.45); }
  zoom(d) { if (this.mode === 'rover') this.far = clamp(this.far * Math.exp(-d * 1.4), 7, 34); }
  step(dt, input, ground) { const n = Math.max(1, Math.min(6, Math.ceil(dt / 0.018))); for (let i = 0; i < n; i++) if (this.mode === 'foot') this.walk(dt / n, input, ground); else this.drive(dt / n, input, ground); this.look(ground, dt); }

  walk(dt, input, ground) {
    const s = this.floor(this.p, ground), up = this.up = s.up, g = pull(this.b); this.turn(input.yaw * dt * 1.5, input.pitch * dt * 1.4); this.fwd = level(this.fwd, up); const right = cross(this.fwd, up), deep = this.wet = this.air ? 0 : clamp(s.deep, 0, 2);
    let wish = add([0, 0, 0], this.fwd, input.z, right, input.x); const w = len(wish); if (w > 0) wish = wish.map((x) => x / Math.max(1, w) * (input.boost ? RUN : WALK) * (1 - 0.55 * smooth(0.1, 1, deep)));
    this.vel = add(this.vel, up, -dot(this.vel, up)); this.vel = add(this.vel, add(wish, this.vel, -1), 1 - Math.exp(-dt * (this.air ? 1.2 : 11)));
    if (input.jump && !this.air && deep < 0.8) { this.air = true; this.rise = leap(g); }
    // Anda para onde der: se há um degrau alto, um barranco ou a nave no caminho, escorrega de lado
    const go = len(this.vel) * dt, from = s.alt; if (go > 1e-6) { let ok = false; for (const a of [0, 0.4, -0.4, 0.9, -0.9, 1.35, -1.35]) { const v = a ? spin(this.vel, up, a).map((x) => x * Math.cos(a)) : this.vel, p = add(this.p, v, dt), q = this.floor(p, ground), climb = from - q.alt; if (this.blocked(p, 0.35) && !this.blocked(this.p, 0.3) || q.deep > WADE && q.deep > s.deep || climb > STEP || climb > 0 && !q.stone && dot(q.normal, q.up) < 0.6 || q.stone && this.air && q.alt < -0.25) continue; this.p = p; if (a) this.vel = v; ok = true; break; } if (!ok) this.vel = [0, 0, 0]; }
    const q = this.floor(this.p, ground); if (this.air) { this.rise -= g * dt; if (this.rise > 0 && roof(...this.local(this.p)) < HEAD + this.rise * dt) this.rise = 0; /* o casco é o teto */ const h = q.alt + this.rise * dt; if (h <= 0 && this.rise <= 0) { this.p = add(this.p, q.up, -q.alt); this.lag = clamp(this.lag - 0.05 * Math.min(4, -this.rise), -0.35, 0.6); this.air = false; this.rise = 0; } else this.p = add(this.p, q.up, this.rise * dt); }
    else if (q.alt > STEP + 0.1) { this.air = true; this.rise = 0; } else { this.lag = clamp(this.lag + q.alt, -0.7, 0.7); this.p = add(this.p, q.up, -q.alt); }
    this.lag *= Math.exp(-dt * 11); this.speed = len(this.vel); if (!this.air) this.stride += this.speed * dt;
  }

  drive(dt, input, ground) {
    const r = this.rover, s = ground.stand(r.p), up = this.up = s.up, g = pull(this.b), grip = clamp(g / 3, 0.35, 1); r.fwd = level(r.fwd, up); this.wet = clamp(s.deep, 0, 2);
    const want = input.z > 0 ? (input.boost ? DASH : CRUISE) * (1 - 0.6 * smooth(0.1, 0.6, this.wet)) : input.z < 0 ? -5 : 0, stop = input.jump || want * r.v < 0; if (!r.air) { const a = (input.jump ? 14 : stop ? 12 : want ? 6.5 : 2.2) * grip * dt, goal = input.jump ? 0 : want; r.v += clamp(goal - r.v, -a, a); const slope = dot(r.fwd, r.up); if (Math.abs(r.v) > 0.3 || Math.abs(slope) > 0.6) r.v += slope * g * dt * 0.55; }
    r.steer += (clamp(input.x, -1, 1) - r.steer) * (1 - Math.exp(-dt * 7)); if (!r.air) r.fwd = spin(r.fwd, up, -r.steer * r.v / 7 / (1 + r.v * r.v / 150) * dt); // devagar, o raio da curva é o das rodas viradas: 7 metros
    const dir = Math.sign(r.v) || 1, right = cross(r.fwd, up), ahead = [0, -TRACK, TRACK].map((x) => ground.stand(add(r.p, r.fwd, dir * (AXLE + WHEEL) + r.v * dt, right, x))), nose = ahead.reduce((a, b) => (b.alt < a.alt ? b : a)), wall = s.alt - nose.alt; let next = add(r.p, r.fwd, r.v * dt); if (!r.air && (wall > CLIMB && (nose.stone || dot(nose.normal, nose.up) < 0.62) || nose.deep > FORD && nose.deep > s.deep) || [0, -1, 1].some((x) => this.blocked(add(next, r.fwd, dir * BODY.long, right, x * BODY.side), 0.3))) { next = r.p; r.v *= -0.2; } // bate e volta um pouco
    const at = WHEELS.map(([x, z]) => -ground.stand(add(next, right, x, r.fwd, z)).alt), mean = at.reduce((a, b) => a + b, 0) / 6, pitch = (at[2] + at[5] - at[0] - at[3]) / 4 / AXLE, roll = (at[3] + at[4] + at[5] - at[0] - at[1] - at[2]) / 6 / TRACK, n = unit(add(up, r.fwd, -clamp(pitch, -1, 1), right, -clamp(roll, -0.8, 0.8)));
    r.rise -= g * dt; const fly = r.rise * dt; if (fly > mean + 0.015) { next = add(next, up, fly); r.air = true; } // o chão some embaixo das rodas: o veículo voa, e muito mais longe onde a gravidade é fraca
    else { const h = mean > 0 ? mean * (1 - Math.exp(-dt * 22)) : Math.max(mean, fly - 0.02); if (r.air) { this.lag = clamp(this.lag - 0.04 * Math.min(6, -r.rise), -0.4, 0.4); r.rise = 0; } r.air = false; next = add(next, up, h); const most = Math.abs(r.v) * 0.55; r.rise += (clamp(h / dt, -most, most) - r.rise) * (1 - Math.exp(-dt * 16)); }
    r.p = next; const k = r.air ? 0.4 : 10; r.up = unit(add(r.up, add(n, r.up, -1), 1 - Math.exp(-dt * k))); this.lag *= Math.exp(-dt * 7); r.roll = (r.roll + r.v * dt / WHEEL) % (Math.PI * 2);
    WHEELS.forEach(([x, z], i) => { const plane = pitch * z + roll * x + mean, h = r.air ? -0.16 : clamp(at[i] - plane, -0.2, 0.26); r.hop[i] += (h - r.hop[i]) * (1 - Math.exp(-dt * 18)); });
    this.idle += dt; const back = input.yaw || input.pitch; if (back) { this.view += input.yaw * dt * 1.6; this.tilt = clamp(this.tilt + input.pitch * dt, -1.2, 0.5); this.idle = 0; } if (this.idle > 1.4 && Math.abs(r.v) > 1.5) { const e = Math.exp(-dt * 1.8); this.view = Math.atan2(Math.sin(this.view), Math.cos(this.view)) * e; this.tilt = -0.2 + (this.tilt + 0.2) * e; }
    this.speed = Math.abs(r.v); this.p = r.p;
  }

  /** Põe a câmera: `eye`, `dir` e `top`, no referencial do corpo. */
  look(ground, dt = 0) {
    const up = this.up ??= this.park.up; if (this.mode === 'foot') { const c = Math.cos(this.pitch), sink = Math.min(this.wet, WADE) * 0.92, bob = this.air ? 0 : Math.sin(this.stride * 2.4) * 0.022 * Math.min(1, this.speed / 3); this.eye = add(this.p, up, TALL + this.lag + bob - sink); this.dir = add([0, 0, 0], this.fwd, c, up, Math.sin(this.pitch)); this.top = up; return; }
    const r = this.rover, k = dt ? 1 - Math.exp(-dt * 6) : 1; this.soft = this.soft && dt ? unit(add(this.soft, add(r.fwd, this.soft, -1), k)) : r.fwd; const f = spin(level(this.soft, up), up, this.view), dir = add([0, 0, 0], f, Math.cos(this.tilt), up, Math.sin(this.tilt)), pivot = add(r.p, up, 2.9 + this.lag); let far = this.far; for (let t = 2; t < this.far + 0.5; t += 0.5) if (inside(...this.local(add(pivot, dir, -t)))) { far = t - 0.5; break; }
    this.room = Math.min(far, dt ? (this.room ?? far) + dt * 9 : far); let eye = add(pivot, dir, -this.room); // a câmera segue o veículo com um pequeno atraso e não entra na nave
    const s = ground.stand(eye), low = 0.7 - s.alt; this.push = Math.max(low, (this.push ?? 0) - dt * 3, 0); if (this.push > 0) eye = add(eye, up, this.push); this.eye = eye; this.dir = unit(add(r.p, up, 2.7 + this.lag * 0.5, eye, -1, dir, 2)); this.top = up;
  }

  // ---- Gravação: um acréscimo opcional ao que a nave já guarda ----
  save() { const r = this.rover, n = (v) => v.map((x) => +x.toFixed(4)); return { mode: this.mode, p: n(this.p), fwd: n(this.fwd), pitch: +this.pitch.toFixed(3), rover: r && { p: n(r.p), fwd: n(r.fwd) } }; }
  /** @returns este passeio, no ponto em que foi gravado */
  restore(s, ground) {
    const ok = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), close = (p) => len(add(p, this.park.base, -1)) < 2e5; if (s.rover && ok(s.rover.p) && ok(s.rover.fwd) && close(s.rover.p)) { const r = this.unload(s.rover.p, s.rover.fwd, ground), [x, , z] = this.local(r.p); if (gap(x, z) > 1.5) this.rover = r; } /* partidas antigas o deixavam onde hoje está o casco */ if (!ok(s.p) || !ok(s.fwd) || !close(s.p)) return this;
    const q = this.floor(s.p, ground), to = add(s.p, q.up, -q.alt); this.up = q.up; if (!this.blocked(to, 0.3)) this.p = to; this.fwd = level(s.fwd, q.up); this.pitch = Number.isFinite(s.pitch) ? clamp(s.pitch, -1.45, 1.45) : 0; if (s.mode === 'rover' && this.rover) { this.mode = 'rover'; this.p = this.rover.p; this.soft = null; } this.look(ground); return this;
  }
}
