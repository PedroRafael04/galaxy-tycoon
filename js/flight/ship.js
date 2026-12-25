// A nave: posição de altíssima precisão, voo livre com acelerador logarítmico, órbita e viagem automática.
import * as THREE from 'three';
import { UNIVERSE_RADIUS } from '../config.js';
import { clampThrottle, enters, follow, HOLD, pace, stays } from './throttle.js';
import { relative, offset, len, EARTH } from '../universe/position.js';
import { describe } from '../universe/galaxy.js';
import { starFrame, starRadius } from '../render/star-body.js';
import { diskFrame } from '../render/hole.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const ease = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4);
const lookAt = (dir, up) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, up));
export const HORIZON_STOP = 2; // raios de Schwarzschild: o mais perto que a nave chega
const STAR_STOP = 1.25;       // raios da estrela: a nave não encosta na superfície
const stopOf = (st) => (st.s.kind === 'bh' ? HORIZON_STOP : STAR_STOP);
/** Distância mínima segura do centro de uma galáxia ou de uma estrela. */
const floorOf = (o) => (o.central ? o.R * HORIZON_STOP : o.body ? o.R * bodyStop(o) : o.neb ? o.R * 0.05 : o.star ? starRadius(o) * stopOf(o) : describe(o).bh.rs * HORIZON_STOP);
/** Raios de um corpo: planetas de gás e com ar têm uma margem maior, e os irregulares já são medidos pelo ponto mais alto. */
const bodyStop = (b) => (b.gas ? 1.06 : b.round === false ? 1.12 : b.P > 0.01 ? 1.025 : 1.012);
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

  setThrottle(x) { this.throttle = clampThrottle(x); }
  halt() { this.vel.set(0, 0, 0); this.pace = null; this.trip = null; }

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
  update(dt, input, nearest, target, star, body) {
    if (this.trip) {
      if (input.moving) { this.trip = null; this.focus = null; } else return this.stepTrip(dt);
    }
    const world = body && (body.d < body.b.R * 3000 || this.anchor === body.b.pos && body.d < body.b.R * 6000) ? { s: body.b, rel: body.rel, d: body.d } : null;
    if (world) this.reanchor(world.s.pos);
    else if (star && star.d < Math.max(0.02, star.R * 400)) this.reanchor(star.s.pos);
    else if (nearest && nearest.d < nearest.g.R * 40) this.reanchor(nearest.g.pos);
    else if (len(this.off) > 5e7) this.reanchor(this.position());

    if (input.gas) this.setThrottle(this.throttle + input.gas * HOLD * dt);
    this.rotate(input.yaw * dt, input.pitch * dt, input.roll * dt);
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
        if (world && this.guest) cap(clear(world) * (V(world.rel).dot(dir) < 0 ? 3 : 1));
        if (star && this.guest) cap(clear(star) * (V(star.rel).dot(dir) < 0 ? 4 : 1.1));
        if (nearest && nearest.d < nearest.g.R * 2.5) cap(clear(nearest) * (V(nearest.rel).dot(dir) < 0 ? 4 : 1.1)); // sair é mais rápido que entrar
        if (target && V(target.rel).normalize().dot(dir) > 0.85) cap(clear(target) * 1.1);
        if (speed >= limit * 0.98) { this.limited = true; speed = Math.min(speed, limit); this.pace = Math.log10(speed); this.throttle = follow(this.throttle, this.pace, dt); }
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
    if (star) hold(star.s, star.R * stopOf(star.s)); if (world) hold(world.s, floorOf(world.s));
    const home = relative(this.position(), EARTH), r = len(home);
    this.atEdge = r > UNIVERSE_RADIUS * 0.9995;
    if (r > UNIVERSE_RADIUS) this.off = this.off.map((o, i) => o - home[i] * (1 - UNIVERSE_RADIUS / r));
    return null;
  }

  /** Planetas andam de um dia para o outro: `at` guarda junto de qual corpo a nave parou. */
  save(at = null) { return { anchor: this.anchor, at: at && this.anchor === at.pos ? at.id : undefined, off: this.off, quat: this.quat.toArray(), throttle: this.throttle }; }
  load(s, byId) {
    if (!s?.anchor || !s.off?.every(Number.isFinite)) return false;
    const at = s.at && byId?.(s.at)?.pos; this.anchor = at && len(relative(at, s.anchor)) < 0.1 ? at : s.anchor; // longe dali, é outro corpo com o mesmo id: a nave fica onde parou
    this.off = [...s.off]; this.quat.fromArray(s.quat); this.setThrottle(s.throttle); this.halt(); this.motion.set(0, 0, 0);
    return true;
  }
}
