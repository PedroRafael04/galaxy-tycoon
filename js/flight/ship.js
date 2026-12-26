// A nave: posição de altíssima precisão, voo livre com acelerador logarítmico, órbita e viagem automática.
import * as THREE from 'three';
import { UNIVERSE_RADIUS } from '../config.js';
import { clampThrottle, enters, EYE, follow, groundCap, HOLD, LIFT, lowest, pace, sinkRate, stays } from './throttle.js';
import { KEEL, LEGS, PILOT, plumb, settle } from './hull.js';
import { axesOf, angleOf, setAngle, toBody, toSpace } from '../planet/spin.js';
import { landable, LY_M } from '../planet/ground.js';
import { relative, offset, len, EARTH } from '../universe/position.js';
import { describe } from '../universe/galaxy.js';
import { starFrame, starRadius } from '../render/star-body.js';
import { diskFrame } from '../render/hole.js';
import { Outing } from './outing.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
/** Rotação que leva do referencial de um corpo ao do universo. */
const AXES = (m) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1));
const ease = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4);
const lookAt = (dir, up) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, up));
export const HORIZON_STOP = 2; // raios de Schwarzschild: o mais perto que a nave chega
const STAR_STOP = 1.25;       // raios da estrela: a nave não encosta na superfície
const stopOf = (st) => (st.s.kind === 'bh' ? HORIZON_STOP : STAR_STOP);
/** Distância mínima segura do centro de uma galáxia ou de uma estrela. */
const floorOf = (o) => (o.central ? o.R * HORIZON_STOP : o.body ? o.R * bodyStop(o) : o.neb ? o.R * 0.05 : o.star ? starRadius(o) * stopOf(o) : describe(o).bh.rs * HORIZON_STOP);
/** Raios de um corpo: planetas de gás e com ar têm uma margem maior, e os irregulares já são medidos pelo ponto mais alto. */
const bodyStop = (b) => (b.gas ? 1.06 : b.round === false ? 1.12 : b.P > 0.01 ? 1.025 : 1.012);
const CLIMB = 60;              // metros: a decolagem devolve os controles a esta altura. Sobre as nuvens, a mil
const moorable = (b) => b.gas === true || landable(b); // onde a nave pode ficar parada: em chão, no mar ou sobre as nuvens de um gigante gasoso
const TELE = 1.9; // objetos reais são vistos de mais longe e com zoom, sem a distorção de perspectiva de uma foto de perto

export class Ship {
  constructor() {
    this.anchor = EARTH;         // ponto de referência; perto de uma galáxia, é o centro dela
    this.off = [0, 0, 1e5];      // deslocamento em relação à referência, em anos-luz
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.throttle = 4.3; this.pace = null; // ritmo atual, em log10; nulo com a nave parada
    this.assist = true; this.trip = null; this.focus = null; this.guest = null; // guest: id da estrela principal do sistema em que a nave entrou. Os outros ela só atravessa
    this.motion = new THREE.Vector3(); // velocidade real, com direção: na viagem automática, vem da trajetória
    this.realSpeed = 0; this.limited = false; this.atEdge = false;
    this.land = null;            // pouso: { b, phase: 'down' descendo | 'set' pousada | 'up' subindo, t, head: para onde a nave aponta, no referencial do corpo }. Pousada, o piloto olha em volta e ela não gira
    this.out = null;             // passeio fora da nave, a pé ou no veículo (outing.js). Enquanto dura, `off` e `quat` são os da câmera, e a nave fica pousada
    this.site = null;            // chão embaixo da nave: { b, alt: metros, sink: metros por segundo, up, normal, put }
    this.zoom = 1;               // campo de visão: abaixo de 1, a câmera age como teleobjetiva
  }

  position() { return offset(this.anchor, this.off); }
  vectorTo(g) { const r = relative(g.pos, this.anchor); return [r[0] - this.off[0], r[1] - this.off[1], r[2] - this.off[2]]; }

  reanchor(p) {
    if (p === this.anchor) return;
    const r = relative(this.anchor, p);
    this.off = this.off.map((o, i) => o + r[i]); this.anchor = p;
  }

  rotate(yaw, pitch, roll) {
    this.quat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))).normalize();
  }

  /** Gira em torno do centro de uma galáxia mantendo a distância. */
  orbit(g, yaw, pitch) {
    const local = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const world = this.quat.clone().multiply(local).multiply(this.quat.clone().invert());
    this.reanchor(g.pos);
    const v = V(this.off).applyQuaternion(world); this.off = [v.x, v.y, v.z];
    this.quat.premultiply(world).normalize();
  }

  /** A nave perto do chão gira junto com o corpo. @param a radianos */
  carry(b, a) {
    if (this.trip) return; const q = new THREE.Quaternion().setFromAxisAngle(V(axesOf(b).slice(6)), a), v = V(this.off).applyQuaternion(q);
    this.off = [v.x, v.y, v.z]; this.quat.premultiply(q).normalize(); this.vel.applyQuaternion(q);
  }

  // ---- Pouso ----
  /** Pousa, decola ou desiste do que estiver fazendo. @returns falso se não há onde pousar */
  toggleLanding() {
    if (this.out) return true;
    const l = this.land; if (l) { this.land = l.phase === 'down' ? null : { ...l, phase: l.phase === 'set' ? 'up' : 'down', t: 0 }; this.vel.set(0, 0, 0); this.pace = null; return true; }
    if (!this.site || this.trip) return false; this.land = { b: this.site.b, phase: 'down', t: 0 }; this.pace = null; return true;
  }
  // ---- Fora da nave ----
  /** A tecla de sair e entrar. @returns 'out', 'in', 'drive', 'leave', ou o motivo de não dar: 'fly', 'sea', 'gas', 'far' */
  toggleOuting(ground) {
    const o = this.out; if (o) { if (!ground.solid(o.b)) return 'far'; const did = o.act(ground); if (did === 'board') { this.board(); return 'in'; } return did ?? 'far'; }
    const l = this.land, s = this.site; if (l?.phase !== 'set' || !s) return 'fly'; if (s.gas) return 'gas'; const m = axesOf(l.b), eye = toBody(m, this.off).map((x) => x * LY_M); if (ground.stand(eye, false).deep > 0.3) return 'sea';
    this.cabin = this.stowed(); this.out = new Outing(l.b, eye, this.heading(), ground); this.site = null; this.view(); return 'out';
  }
  /** Lugar e giro da nave, no referencial do corpo. */
  stowed() { const m = axesOf(this.land.b); return { off: toBody(m, this.off), quat: AXES(m).invert().multiply(this.quat), head: this.heading() }; }
  /** Para onde a nave aponta durante o pouso, no referencial do corpo. Fica escolhido no começo da descida. */
  heading() {
    const l = this.land; if (l.head) return l.head; const up = V(this.off).normalize(), f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quat), flat = f.clone().addScaledVector(up, -f.dot(up));
    if (flat.length() < 0.2) { flat.copy(new THREE.Vector3(0, 1, 0).applyQuaternion(this.quat)).multiplyScalar(-Math.sign(f.dot(up)) || 1); flat.addScaledVector(up, -flat.dot(up)); } return l.head = toBody(axesOf(l.b), flat.normalize().toArray());
  }
  /** De volta à cabine, com o veículo recolhido. */
  board() { const { b } = this.out, m = axesOf(b); this.reanchor(b.pos); this.off = toSpace(m, this.cabin.off); this.quat.copy(AXES(m)).multiply(this.cabin.quat).normalize(); this.out = null; this.land = { b, phase: 'set', t: 0, head: this.cabin.head }; this.motion.set(0, 0, 0); this.realSpeed = 0; }
  /** Câmera do passeio, no universo. */
  view(dt = 0) {
    const o = this.out, m = axesOf(o.b), was = this.seen; this.reanchor(o.b.pos); this.off = toSpace(m, o.eye).map((x) => x / LY_M); this.quat.copy(lookAt(V(toSpace(m, o.dir)), V(toSpace(m, o.top)))); this.seen = [...o.eye];
    if (dt && was) this.motion.copy(V(toSpace(m, o.eye.map((x, i) => x - was[i])))).divideScalar(LY_M * dt); else this.motion.set(0, 0, 0); this.realSpeed = o.speed / LY_M;
  }

  /** Durante a descida, procura em volta um lugar onde a nave inteira caiba, plano e sem pedra grande, poucos pontos por quadro, e desliza até ele. */
  seek(dt, alt, s, ground) {
    const l = this.land, m = axesOf(l.b), p = toBody(m, this.off).map((x) => x * LY_M), up = toBody(m, s.up); if (alt > 140 || s.gas || s.sea) return;
    if (!l.hunt) { const e = Math.abs(up[2]) < 0.9 ? [-up[1], up[0], 0] : [0, -up[2], up[1]], k = Math.hypot(...e), E = e.map((x) => x / k), N = [up[1] * E[2] - up[2] * E[1], up[2] * E[0] - up[0] * E[2], up[0] * E[1] - up[1] * E[0]]; l.hunt = { E, N, from: p, i: 0, best: Infinity, to: null }; }
    const h = l.hunt, head = this.heading(), at = (x, y) => h.from.map((q, i) => q + h.E[i] * x + h.N[i] * y); for (let n = 0; n < 3 && (h.i < 41 || h.i < 89 && h.best > 3) && h.best > 1.3; n++, h.i++) { // em chão ruim, procura mais longe
      const ring = Math.ceil(h.i / 8), a = h.i * Math.PI / 4 + ring * 0.4, sky = at(ring * 13 * Math.cos(a), ring * 13 * Math.sin(a)), g = ground.stand(sky, false), U = g.up, c = sky.map((q, i) => q - U[i] * g.alt); let stone = 0, wet = 0;
      const v = head[0] * U[0] + head[1] * U[1] + head[2] * U[2], w = head.map((q, i) => q - U[i] * v), k = Math.hypot(...w) || 1, F = w.map((q) => q / k), R = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]];
      const H = [...LEGS, ...KEEL].map(([x, f]) => { const p = c.map((q, i) => q + F[i] * (f - PILOT) + R[i] * x), y = plumb(ground, p, U), s = ground.stand(p.map((q, i) => q + U[i] * y), true); if (s.stone) stone += 0.3 + Math.min(4, -s.alt * 0.4); if (s.deep > 0.2) wet = 20; return y; });
      const q = settle(H.slice(0, LEGS.length), H.slice(LEGS.length)), cost = q.spread + Math.hypot(q.pitch, q.roll) * 9 + Math.max(0, q.bump - 0.6) * 1.5 + stone + wet + ring * 0.12; // o que as pernas não alcançam, a ladeira, o chão que chegaria à barriga, as pedras e a água
      if (cost < h.best - 0.05) { h.best = cost; h.to = c; }
    }
    h.far = 0; if (!h.to || alt < 1) return; const under = toBody(m, s.put(0)).map((x) => x * LY_M), d = h.to.map((x, i) => x - under[i]), v = d[0] * up[0] + d[1] * up[1] + d[2] * up[2], flat = d.map((x, i) => x - up[i] * v), far = h.far = Math.hypot(...flat); if (far < 0.02) return; const go = Math.min(far, Math.min(18, 0.6 + far * 1.4) * dt); this.off = toSpace(m, p.map((x, i) => (x + flat[i] / far * go) / LY_M));
  }

  /** Um quadro de pouso ou decolagem. */
  stepLanding(dt, input, ground) {
    const l = this.land, b = l.b; this.reanchor(b.pos); this.limited = false; this.pace = null; const before = V(this.off); if (l.phase === 'down' && !input.moving) this.seek(dt, this.site?.alt ?? Infinity, ground.probe(this.off), ground); const s = ground.probe(this.off), up = V(s.up), rest = s.rest ?? EYE; l.t += dt; let alt = s.alt;
    if (l.phase === 'set') alt = rest; else if (l.phase === 'down') { if (input.moving) { this.land = null; return; } const far = Math.abs(alt - rest), go = Math.min(Math.max(sinkRate(far), s.gas ? 15 : 0) * Math.min(1, l.t * 1.5) * dt, far); alt = s.gas ? alt - Math.sign(alt - rest) * go : Math.max(rest + ((l.hunt?.far ?? 0) > 10 ? Math.min(12, Math.max(0, alt - rest)) : 0), alt - go); if (Math.abs(alt - rest) < 0.02) { l.phase = 'set'; l.t = 0; alt = rest; } }
    else { alt += (s.gas ? 12 : 1) * Math.min(30, 3 + l.t * 14) * dt; if (alt > (s.gas ? rest + 1000 : CLIMB)) { this.land = null; this.setThrottle(Math.log10(30 / LY_M)); } }
    this.off = s.put(alt); this.vel.set(0, 0, 0);
    if (l.phase === 'set' && s.sea) { const n = V(s.sea), was = l.lean ?? up; this.quat.premultiply(new THREE.Quaternion().setFromUnitVectors(was, n)).normalize(); l.lean = n; } // no mar, a nave balança com as ondas
    if (l.phase === 'down' && alt < 6e4) { // endireita a nave com o horizonte, sem mudar para onde ela aponta
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quat), top = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quat), flat = ahead.clone().addScaledVector(up, -ahead.dot(up)); if (flat.length() < 0.2) flat.copy(top).multiplyScalar(-Math.sign(ahead.dot(up)) || 1).addScaledVector(up, -flat.dot(up));
      flat.normalize().addScaledVector(up, -0.1).normalize(); this.quat.slerp(lookAt(flat, up), 1 - Math.exp(-dt * 1.6));
    }
    this.realSpeed = l.phase === 'set' ? 0 : V(this.off).sub(before).length() / Math.max(dt, 1e-3); this.motion.copy(V(this.off).sub(before)).divideScalar(Math.max(dt, 1e-3)); if (l.phase === 'set') this.motion.set(0, 0, 0);
    this.site = { b, ...s, alt, sink: l.phase === 'set' ? 0 : (s.alt - alt) / Math.max(dt, 1e-3) };
  }

  setThrottle(x) { this.throttle = clampThrottle(x); }
  halt() { if (this.out) return; if (this.land?.phase === 'down') this.land = null; this.vel.set(0, 0, 0); this.pace = null; this.trip = null; }

  /** Viagem automática até uma estrela, terminando com ela inteira na tela. */
  travelStar(s) {
    this.reanchor(s.pos); this.vel.set(0, 0, 0);
    const R = starRadius(s), axis = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...(s.s.kind === 'bh' ? diskFrame(s) : starFrame(s)))), d0 = Math.max(len(this.off), R * stopOf(s)), from = V(this.off).normalize();
    if (!from.lengthSq()) from.set(1, 0, 0);
    const side = Math.sign(from.dot(axis)) || 1, flat = from.clone().addScaledVector(axis, -from.dot(axis)); if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0).cross(axis);
    const el = s.s.kind === 'bh' ? 0.17 : 0.3, to = flat.normalize().multiplyScalar(Math.cos(el)).addScaledVector(axis, side * Math.sin(el)).normalize(), narrow = innerWidth < innerHeight ? 1.9 : 1;
    const d1 = R * narrow * ({ ns: 13, wr: 9, lbv: 7, wd: 5.5, bh: s.s.acc ? 34 : 20 }[s.s.kind] ?? 4.6);
    this.focus = s.g;
    this.trip = { z0: this.zoom, z1: 1, g: s, view: 'star', from, to, l0: Math.log(d0), l1: Math.log(d1), q0: this.quat.clone(), up: axis.multiplyScalar(side), t: 0, time: Math.min(9, 2.6 + 0.5 * Math.abs(Math.log10(d0 / d1))) };
  }

  /** Viagem automática até um planeta, lua ou asteroide: chega pelo lado iluminado, com um pouco de noite à vista e, se houver anéis, acima da face que recebe luz. */
  travelBody(b) {
    this.reanchor(b.pos); this.vel.set(0, 0, 0);
    const d0 = Math.max(len(this.off), b.R * bodyStop(b)), from = V(this.off).normalize(), narrow = innerWidth < innerHeight ? 1.9 : 1; if (!from.lengthSq()) from.set(1, 0, 0);
    const sun = V(b.d).normalize().negate(), axis = V(b.pole), side = new THREE.Vector3().crossVectors(axis, sun); if (side.lengthSq() < 1e-3) side.set(1, 0, 0).cross(sun); side.normalize(); if (side.dot(from) < 0) side.negate();
    const ring = b.rings && b.rings.out < 8 ? b.rings.out : 0, face = ring && axis.dot(sun) < 0 ? -1 : 1, to = sun.multiplyScalar(0.72).addScaledVector(side, 0.66).addScaledVector(axis, ring ? 0.42 * face : 0.16).normalize(), d1 = b.R * narrow * (ring ? 1.3 + ring * 1.7 : 3.15);
    this.focus = b.g;
    this.trip = { z0: this.zoom, z1: 1, g: b, view: 'body', from, to, l0: Math.log(d0), l1: Math.log(d1), q0: this.quat.clone(), up: axis, t: 0, time: Math.min(9, 2.4 + 0.45 * Math.abs(Math.log10(d0 / d1))) };
  }

  /** Entra em um sistema estelar e para acima do plano das órbitas, com todas elas à vista. */
  travelSystem(sys) {
    const s = sys.star; this.reanchor(sys.center ? { c: s.pos.c, l: s.pos.l, d: sys.center } : s.pos); this.vel.set(0, 0, 0); const R = starRadius(s), axis = V(sys.frame.z), d0 = Math.max(len(this.off), R * STAR_STOP), from = V(this.off).normalize(); if (!from.lengthSq()) from.set(1, 0, 0);
    const up = Math.sign(from.dot(axis)) || 1, flat = from.clone().addScaledVector(axis, -from.dot(axis)); if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0).cross(axis);
    const to = flat.normalize().multiplyScalar(0.86).addScaledVector(axis, up * 0.5).normalize(), d1 = sys.span / 63241.1 * (innerWidth < innerHeight ? 3.4 : 1.95);
    this.focus = s.g; this.trip = { z0: this.zoom, z1: 1, g: s, view: 'system', from, to, l0: Math.log(d0), l1: Math.log(d1), q0: this.quat.clone(), up: axis.multiplyScalar(up), t: 0, time: Math.min(9, 2.6 + 0.5 * Math.abs(Math.log10(d0 / d1))) };
  }

  /** Viagem automática até uma nebulosa. As reais são mostradas como a Terra as vê, com o norte para cima. */
  travelNebula(n) {
    this.reanchor(n.pos); this.vel.set(0, 0, 0);
    const d0 = Math.max(len(this.off), n.R * 0.02), from = V(this.off).normalize(), narrow = innerWidth < innerHeight ? 1.8 : 1; if (!from.lengthSq()) from.set(0, 0, 1);
    const d1 = n.R * 2.35 * narrow, to = n.view ? V(n.view.dir) : from.clone(), up = n.view ? V(n.view.up) : new THREE.Vector3(0, 1, 0).applyQuaternion(this.quat);
    if (Math.abs(up.dot(to)) > 0.95) up.set(1, 0, 0).cross(to).normalize();
    this.focus = n.g;
    this.trip = { z0: this.zoom, z1: 1, g: n, view: 'nebula', from, to, l0: Math.log(d0), l1: Math.log(d1), q0: this.quat.clone(), up, t: 0, time: Math.min(9, 2.6 + 0.5 * Math.abs(Math.log10(d0 / d1))) };
  }

  /** Viagem automática: a distância cai em escala logarítmica, então todo trecho tem ritmo parecido. */
  travel(g, view = 'galaxy') {
    this.reanchor(g.pos); this.vel.set(0, 0, 0);
    const bh = describe(g).bh, axis = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...g.quat));
    const d0 = Math.max(len(this.off), bh.rs * 2), from = V(this.off).normalize();
    if (!from.lengthSq()) from.set(0, 0, 1);
    const side = Math.sign(from.dot(axis)) || 1, inside = view === 'inside', el = (view === 'hole' ? 11 : inside ? 3 : 36) * Math.PI / 180, real = view === 'galaxy' && g.over.view;
    const flat = from.clone().addScaledVector(axis, -from.dot(axis));
    if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0).cross(axis);
    // Galáxias do Atlas são mostradas como a Terra as vê, com o norte para cima.
    const to = real ? V(real.dir) : flat.normalize().multiplyScalar(Math.cos(el)).addScaledVector(axis, side * Math.sin(el)).normalize();
    const sun = inside && g.id === '0.0.0.0.0' && relative(EARTH, g.pos); if (sun) to.copy(V(sun).normalize()); // na Via Láctea, entra-se pela nossa vizinhança
    const narrow = innerWidth < innerHeight ? 1.7 : 1;
    const d1 = inside ? (sun ? len(sun) * 1.00003 : g.R * 0.42) : view === 'hole' ? bh.rs * 34 * narrow : g.R * describe(g).visual.view * narrow * (real ? TELE : 1);
    this.focus = g;
    this.trip = { z0: this.zoom, z1: real ? 1 / TELE : 1, g, view, from, to, l0: Math.log(d0), l1: Math.log(d1), q0: this.quat.clone(), up: real ? V(real.up) : axis.multiplyScalar(side), t: 0,
      time: Math.min(9, 2.8 + 0.55 * Math.abs(Math.log10(d0 / d1))) + 1.8 * Math.max(0, Math.log10(d0 / 1e8)) }; // de muito longe, mais tempo para ver a cor mudar
  }

  stepTrip(dt) {
    const k = this.trip, before = V(this.off);
    k.t = Math.min(1, k.t + dt / k.time);
    const s = ease(k.t); this.zoom = k.z0 + (k.z1 - k.z0) * s;
    const a = k.from.angleTo(k.to);
    const dir = a < 1e-4 ? k.to.clone() : k.from.clone().multiplyScalar(Math.sin((1 - s) * a)).addScaledVector(k.to, Math.sin(s * a)).normalize();
    const d = Math.exp(k.l0 + (k.l1 - k.l0) * s);
    this.off = [dir.x * d, dir.y * d, dir.z * d];
    const look = lookAt(dir.clone().negate(), k.up), turn = Math.min(1, k.t * 2.6);
    this.quat.copy(k.q0).slerp(look, turn * turn * (3 - 2 * turn));
    this.motion.copy(V(this.off).sub(before).divideScalar(Math.max(dt, 1e-3))); this.realSpeed = this.motion.length();
    if (k.t >= 1) { this.trip = null; this.realSpeed = 0; this.motion.set(0, 0, 0); this.setThrottle(Math.log10(k.view === 'inside' ? k.g.R * 0.0004 : d * 0.3)); return k; }
    return null;
  }

  /** @returns viagem concluída neste quadro, se houver */
  update(dt, input, nearest, target, star, body, ground = null) {
    if (this.out) { // espera o chão aparecer; sem chão, volta para a nave
      const { b } = this.out; this.reanchor(b.pos); this.site = null; this.zoom += (1 - this.zoom) * (1 - Math.exp(-dt * 3)); this.vel.set(0, 0, 0); if (ground?.solid(b)) { this.late = 0; if (this.again) { this.out.restore(this.again, ground); this.again = null; } this.out.step(dt, input, ground); this.view(dt); } else if ((this.late = (this.late ?? 0) + dt) > 12) this.board(); return null;
    }
    if (this.again && this.land?.phase === 'set' && ground?.solid(this.land.b) && !this.trip) { // partida gravada fora da nave
      const l = this.land, m = axesOf(l.b), s = this.again; this.again = null; this.reanchor(l.b.pos); this.cabin = this.stowed(); this.out = new Outing(l.b, toBody(m, this.off).map((x) => x * LY_M), this.heading(), ground).restore(s, ground); this.view(); return null;
    }
    if (this.trip) this.land = null; const solid = !this.trip && body && ground?.solid(body.b); if (!solid) this.site = null;
    if (this.land && !(solid && this.land.b === body.b)) { if (this.land.phase === 'set' && ground?.coming(this.land.b) && (this.late = (this.late ?? 0) + dt) < 10) return null; this.land = null; } this.late = 0; // pousada, espera o chão aparecer
    if (this.trip) {
      if (input.moving) { this.trip = null; this.focus = null; } else return this.stepTrip(dt);
    }
    const world = body && (body.d < body.b.R * 3000 || this.anchor === body.b.pos && body.d < body.b.R * 6000) ? { s: body.b, rel: body.rel, d: body.d } : null;
    if (world) this.reanchor(world.s.pos);
    else if (star && star.d < Math.max(0.02, star.R * 400)) this.reanchor(star.s.pos);
    else if (this.anchor.d && len(this.off) < 1e-4) ; // jogo recém-aberto junto de um corpo: medir pelo centro da galáxia perderia quilômetros
    else if (nearest && nearest.d < nearest.g.R * 40) this.reanchor(nearest.g.pos);
    else if (len(this.off) > 5e7) this.reanchor(this.position());

    if (this.land) { this.rotate(input.yaw * dt, input.pitch * dt, input.roll * dt); this.stepLanding(dt, input, ground); return null; }
    if (input.gas) this.setThrottle(this.throttle + input.gas * HOLD * dt);
    this.rotate(input.yaw * dt, input.pitch * dt, input.roll * dt);
    const site = solid && world ? ground.probe(this.off, true) : null, start = this.off, from = len(start);
    const dir = new THREE.Vector3(input.x, input.y, -input.z);
    if (input.moving) this.zoom += (1 - this.zoom) * (1 - Math.exp(-dt * 1.2));
    let speed = 0; this.limited = false;
    if (this.guest && !(star?.lead === this.guest && stays(star, !!world))) this.guest = null;
    if (star && !this.guest && dir.lengthSq() && enters(star, 10 ** (this.throttle + (input.boost ? 1 : 0)), this.realSpeed, !!world)) this.guest = star.lead;
    if (dir.lengthSq()) {
      dir.normalize().applyQuaternion(this.quat);
      this.pace = pace(this.pace, this.throttle + (input.boost ? 1 : 0), dt); speed = 10 ** this.pace; let limit = Infinity;
      if (this.assist) {
        const cap = (d) => { limit = Math.min(limit, d); };
        const clear = (e) => { const f = floorOf(e.s ?? e.g); return Math.max(e.d - f, f * 0.02); };
        // Só o sistema em que a nave entrou a segura. No núcleo de uma galáxia há uma estrela a cada instante, e frear em todas impediria de acelerar
        if (site) cap(groundCap(site.alt, -V(site.up).dot(dir)) / LY_M); else if (world && this.guest) cap(clear(world) * (V(world.rel).dot(dir) < 0 ? 3 : 1));
        if (star && this.guest) cap(clear(star) * (V(star.rel).dot(dir) < 0 ? 4 : 1.1));
        if (nearest && nearest.d < nearest.g.R * 2.5) cap(clear(nearest) * (V(nearest.rel).dot(dir) < 0 ? 4 : 1.1)); // sair é mais rápido que entrar
        if (target && !(site && target.s === world.s) && V(target.rel).normalize().dot(dir) > 0.85) cap(clear(target) * 1.1);
        if (speed >= limit * 0.98) { this.limited = true; speed = Math.min(speed, limit); this.pace = Math.log10(speed); this.throttle = follow(this.throttle, site ? Math.max(this.pace, Math.log10(LIFT)) : this.pace, dt); }
      }
    } else this.pace = null;
    const goal = dir.multiplyScalar(speed);
    this.vel.lerp(goal, 1 - Math.exp(-dt * (speed ? 4 : 7)));
    if (!speed && this.vel.length() < 10 ** this.throttle * 1e-3) this.vel.set(0, 0, 0);
    this.off = [this.off[0] + this.vel.x * dt, this.off[1] + this.vel.y * dt, this.off[2] + this.vel.z * dt];
    this.realSpeed = this.vel.length(); this.motion.copy(this.vel);

    // Ninguém atravessa um horizonte de eventos nem uma superfície, seja qual for o ponto de referência da nave
    const hold = (o, min) => { const r = this.vectorTo(o), d = len(r); if (d >= min) return; this.off = this.off.map((x, k) => (d ? x - r[k] * (min - d) / d : x + (k === 2 ? min : 0))); this.vel.set(0, 0, 0); };
    if (nearest) hold(nearest.g, describe(nearest.g).bh.rs * HORIZON_STOP);
    if (star) hold(star.s, star.R * stopOf(star.s)); 
    if (site) this.touch(world.s, site, start, ground, dt); else if (world) hold(world.s, ground?.coming(world.s) ? Math.min(floorOf(world.s), from) : floorOf(world.s)); // o chão ainda não chegou: a nave não desce mais, mas também não é empurrada
    const home = relative(this.position(), EARTH), r = len(home);
    this.atEdge = r > UNIVERSE_RADIUS * 0.9995;
    if (r > UNIVERSE_RADIUS) this.off = this.off.map((o, i) => o - home[i] * (1 - UNIVERSE_RADIUS / r));
    return null;
  }

  /** Toque no chão: a nave desliza sobre ele em vez de atravessar. */
  touch(b, was, from, ground, dt) {
    let s = ground.probe(this.off, true), { alt } = s; const low = lowest(s);
    // Contra uma parede quase vertical, comum nas rochas, subir até o topo seria um salto: a nave escorrega por ela ou para
    const step = V(this.off).sub(V(from)); if (alt < low && was.alt >= low && V(s.put(low)).sub(V(this.off)).length() > step.length() * 6 + 3 / LY_M) {
      const n = V(was.normal), t = step.clone().addScaledVector(n, -Math.min(0, step.dot(n))), slide = [from[0] + t.x, from[1] + t.y, from[2] + t.z], q = ground.probe(slide, true); this.off = q.alt >= low ? slide : [...from]; s = ground.probe(this.off, true); alt = s.alt; this.vel.multiplyScalar(q.alt >= low ? 0.8 : 0); this.realSpeed = this.vel.length(); this.motion.copy(this.vel);
    }
    if (alt < low) { this.off = s.put(low); const n = V(s.normal), into = this.vel.dot(n); if (into < 0) this.vel.addScaledVector(n, -into); this.realSpeed = this.vel.length(); this.motion.copy(this.vel); alt = low; }
    this.site = { b, ...s, alt, sink: (was.alt - alt) / Math.max(dt, 1e-3) };
  }

  /** Planetas andam de um dia para o outro: `at` guarda junto de qual corpo a nave parou. */
  save(at = null) {
    if (this.out) { const o = this.out, { off, land, realSpeed } = this, quat = this.quat.clone(), motion = this.motion.clone(); this.board(); const s = this.save(o.b); this.out = o; this.off = off; this.land = land; this.realSpeed = realSpeed; this.quat.copy(quat); this.motion.copy(motion); s.ground.out = this.again ?? o.save(); return s; } // quem lê é a nave: uma versão antiga do jogo só ignora `out`
    const near = at && this.anchor === at.pos, s = { anchor: this.anchor, at: near ? at.id : undefined, off: this.off, quat: this.quat.toArray(), throttle: this.throttle };
    if (near && len(this.off) < at.R * 1.6 && moorable(at)) { const m = axesOf(at), q = AXES(m).invert().multiply(this.quat); s.ground = { off: toBody(m, this.off), quat: q.toArray(), turn: angleOf(at), landed: this.land?.phase === 'set' }; if (s.ground.landed) s.ground.head = this.heading(); if (this.again && s.ground.landed) s.ground.out = this.again; } // no referencial do corpo, que amanhã estará virado para outro lado
    return s;
  }
  load(s, byId) {
    if (!s?.anchor || !s.off?.every(Number.isFinite)) return false;
    const at = s.at && byId?.(s.at)?.pos; this.anchor = at && len(relative(at, s.anchor)) < 0.1 ? at : s.anchor; // longe dali, é outro corpo com o mesmo id: a nave fica onde parou
    this.off = [...s.off]; this.quat.fromArray(s.quat); this.setThrottle(s.throttle); this.out = this.again = null; this.halt(); this.motion.set(0, 0, 0); this.land = this.site = null;
    const g = s.ground, b = g && s.at && byId?.(s.at); if (b && this.anchor === b.pos && g.off?.every(Number.isFinite) && g.quat?.every(Number.isFinite) && moorable(b)) { setAngle(b, g.turn); const m = axesOf(b); this.off = toSpace(m, g.off); this.quat.copy(AXES(m)).multiply(new THREE.Quaternion(...g.quat)).normalize(); if (g.landed) this.land = { b, phase: 'set', t: 0, head: Array.isArray(g.head) && g.head.length === 3 && g.head.every(Number.isFinite) ? [...g.head] : undefined }; if (g.landed && g.out && typeof g.out === 'object') this.again = g.out; }
    return true;
  }
}
