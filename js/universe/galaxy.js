// Geração de cada galáxia em duas etapas:
//  makeGalaxy  -> dados leves (tipo, massa, tamanho, cor), usados para dezenas de milhares de pontos
//  describe    -> ficha técnica completa, calculada só quando alguém olha para ela
import { MSUN_KG, RS_LY_PER_MSUN, LY_M } from '../config.js';
import { hash, makeRng } from '../core/rng.js';
import { makeName, designation } from './names.js';
import { inventory } from './resources.js';
import { relative, len, EARTH } from './position.js';

// Faixa de log10(massa estelar) por nível da hierarquia, com viés para o lado leve.
const MASS = [[7.6, 11], [9.3, 11.2], [10.1, 11.4], [10.5, 11.6], [10.8, 11.9], [11.1, 12.3]];

const FAMILY_NAME = { S: 'Espiral', SB: 'Espiral barrada', E: 'Elíptica', S0: 'Lenticular', Irr: 'Irregular', R: 'Anelar' };

function pickFamily(rng, m) {
  const r = rng();
  if (m < 8.8) return r < 0.62 ? 'Irr' : 'E';
  if (m > 11.65) return r < 0.72 ? 'E' : r < 0.84 ? 'S0' : 'S';
  return r < 0.36 ? 'S' : r < 0.66 ? 'SB' : r < 0.77 ? 'E' : r < 0.86 ? 'S0' : r < 0.94 ? 'Irr' : 'R';
}

const hsl = (h, s, l) => {
  const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
};

/** Paleta: física como base (núcleo quente e velho, braços azuis e jovens) e uma parcela de exceções. */
function palette(rng, family) {
  const exotic = rng() < 0.22 && family !== 'E';
  const old = family === 'E' || family === 'S0';
  const armHue = exotic ? rng.pick([0.76, 0.88, 0.47, 0.08, 0.98]) + rng.range(-0.03, 0.03)
    : old ? rng.range(0.05, 0.12) : rng.range(0.54, 0.66);
  const coreHue = rng.range(0.045, 0.125);
  return {
    core: hsl(coreHue, rng.range(0.55, 0.95), rng.range(0.66, 0.8)),
    disk: hsl(old ? coreHue + 0.01 : (coreHue + rng.range(-0.02, 0.03)), rng.range(0.25, 0.6), rng.range(0.55, 0.7)),
    arm: hsl((armHue + 1) % 1, old ? 0.35 : rng.range(0.55, 0.95), rng.range(0.58, 0.7)),
    hii: hsl((rng.range(0.88, 1.0) + (exotic ? rng.range(0, 0.6) : 0)) % 1, 0.85, 0.6),
  };
}

/** Quaternion uniforme: orientação do disco no espaço (eixo z local = eixo de rotação). */
function orientation(rng) {
  const u = rng(), a = rng() * 6.283185, b = rng() * 6.283185;
  const p = Math.sqrt(1 - u), q = Math.sqrt(u);
  return [p * Math.sin(a), p * Math.cos(a), q * Math.sin(b), q * Math.cos(b)];
}

function build(level, seed, pos, id, over = {}) {
  const rng = makeRng(seed);
  const [lo, hi] = MASS[level];
  const logM = over.logM ?? lo + (hi - lo) * rng() ** 1.25;
  const family = over.family ?? pickFamily(rng, logM);
  const old = family === 'E';
  const R = over.R ?? (old ? 3.8e4 * 10 ** ((logM - 10.7) * 0.52) : 5.4e4 * 10 ** ((logM - 10.7) * 0.31)) * rng.range(0.8, 1.35);
  const colors = over.colors ?? palette(rng, family);
  const linear = Object.fromEntries(Object.entries(colors).map(([k, c]) => [k, c.map((x) => x ** 1.95)])); // sRGB -> luz linear
  const mixC = [0, 1, 2].map((i) => linear.core[i] * (old ? 0.8 : 0.4) + linear.arm[i] * (old ? 0.2 : 0.6));
  return { id, level, seed, pos, logM, family, R, colors: linear, color: mixC, quat: orientation(rng), over };
}

export const makeGalaxy = (level, seed, pos, id) => build(level, seed, pos, id);

/** A única exceção à geração livre: o centro do universo observável é a Via Láctea. */
export const makeMilkyWay = () => build(0, 0x4d57, EARTH, '0.0.0.0.0', {
  logM: Math.log10(5.4e10), family: 'SB', R: 52000, name: 'Via Láctea', hubble: 'SBbc', bh: 4.3e6, age: 13.6,
  edd: 1e-8, arms: 4, gas: 1.1e10,
  colors: { core: [1, 0.83, 0.58], disk: [0.86, 0.76, 0.62], arm: [0.5, 0.68, 1], hii: [1, 0.36, 0.5] },
});

/** Órbita circular estável mais interna, em raios de Schwarzschild, para spin a. */
function isco(a) {
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  return (3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2))) / 2;
}

const pick = (list, t) => list[Math.max(0, Math.min(list.length - 1, Math.floor(t * list.length)))];

const memo = new WeakMap();
export function describe(g) {
  let d = memo.get(g);
  if (d) return d;
  const rng = makeRng(hash(g.seed, 0x51ab)), o = g.over, f = g.family;
  const stars = 10 ** g.logM;

  // ---- Forma ----
  const stage = rng(); // 0 = braços fechados e bojo grande (a); 1 = braços abertos (d)
  const disc = f !== 'E';
  const ellip = rng.range(0, 0.7);
  const hubble = o.hubble ?? {
    S: 'S' + pick(['a', 'ab', 'b', 'bc', 'c', 'cd', 'd'], stage),
    SB: 'SB' + pick(['a', 'ab', 'b', 'bc', 'c', 'cd', 'd'], stage),
    E: (g.logM > 11.75 ? 'cD ' : g.logM < 8.9 ? 'dE' : 'E') + (g.logM > 11.75 ? '' : Math.round(ellip * 10)),
    S0: 'S0' + pick(['⁻', '', '⁺'], stage), Irr: g.logM < 8.9 ? 'dIrr' : 'Irr', R: '(R)S' + pick(['a', 'b', 'c'], stage),
  }[f].trim();
  const bulge = { S: 0.42 - 0.34 * stage, SB: 0.38 - 0.3 * stage, E: 1, S0: rng.range(0.4, 0.65), Irr: 0.03, R: rng.range(0.15, 0.35) }[f];

  // ---- Matéria ----
  const gasRatio = { S: 0.1 + 0.35 * stage, SB: 0.1 + 0.3 * stage, E: 0.01, S0: 0.03, Irr: 1.1, R: 0.35 }[f];
  const gas = o.gas ?? stars * gasRatio * Math.exp(rng.gauss() * 0.4) * 10 ** (-0.25 * (g.logM - 10));
  const z = Math.min(3.2, 10 ** (0.32 * (g.logM - 10.6) + rng.gauss() * 0.12)) * (f === 'E' ? 1.15 : 1);
  const dust = gas * 0.008 * z;
  const baryons = stars + gas + dust;
  const halo = stars * 22 * 10 ** (Math.abs(g.logM - 10.6) * 0.42) * Math.exp(rng.gauss() * 0.15);
  const total = baryons + halo;
  const starCount = stars / { E: 0.36, S0: 0.38, S: 0.42, SB: 0.42, R: 0.44, Irr: 0.4 }[f];
  const age = o.age ?? (f === 'E' || f === 'S0' ? rng.range(11.2, 13.5) : f === 'Irr' ? rng.range(2.5, 12) : rng.range(8, 13.4));
  const sfr = o.name ? 1.9 : (f === 'E' ? 0.002 : f === 'S0' ? 0.05 : 1) * 0.6 * (gas / 1e9) ** 0.85 * Math.exp(rng.gauss() * 0.5);
  const ml = f === 'E' ? 3.6 : f === 'S0' ? 2.9 : f === 'Irr' ? 0.8 : 2.4 - 1.1 * stage;
  const lum = stars / ml;
  const absMag = 4.83 - 2.5 * Math.log10(lum);
  const bv = f === 'E' ? rng.range(0.88, 1) : f === 'S0' ? rng.range(0.82, 0.93) : f === 'Irr' ? rng.range(0.28, 0.48) : 0.85 - 0.38 * stage;
  const velocity = f === 'E' ? 200 * (stars / 1e11) ** 0.25 : 215 * (baryons / 7e10) ** 0.25; // Faber-Jackson / Tully-Fisher

  // ---- Buraco negro supermassivo ----
  const bhMass = o.bh ?? Math.max(2e4, 4.6e-3 * (stars * Math.max(bulge, 0.03)) ** 1.0 * (stars / 1e11) ** 0.17 * Math.exp(rng.gauss() * 0.75));
  const spin = o.name ? 0.9 : Math.min(0.998, 0.25 + 0.75 * rng() ** 0.6);
  const roll = rng(), fuel = rng();
  // Fração de Eddington: a maioria dorme, uma minoria é o motor mais brilhante do universo.
  const edd = o.edd ?? (roll < 0.62 ? 10 ** rng.range(-8, -5) : roll < 0.8 ? 10 ** rng.range(-5, -2.6) : roll < 0.94 ? 10 ** rng.range(-2.6, -0.9) : 10 ** rng.range(-0.9, 0.15));
  const bhLum = edd * 3.2e4 * bhMass; // em luminosidades solares
  const status = edd < 1e-5 ? 'Quiescente' : edd < 2.5e-3 ? 'LINER (atividade fraca)' : bhLum > 1e12 ? 'Quasar' : 'Núcleo Seyfert';
  const active = edd >= 1e-5;
  const jets = !o.name && (edd >= 2.5e-3 ? fuel < 0.72 : active && fuel < 0.45);
  const rs = RS_LY_PER_MSUN * bhMass;
  const iscoRs = isco(spin);
  const bh = {
    mass: bhMass, spin, edd, lum: bhLum, status, active, jets, rs, iscoRs,
    jetLen: jets ? rng.range(0.7, 2.4) : 0, // em raios da galáxia
    jetSpeed: jets ? 1 - 10 ** -rng.range(1.2, 3) : 0,
    diskTemp: 6.3e5 * (Math.max(edd, 1e-8) ** 0.25) * (bhMass / 1e8) ** -0.25, // K, pico
    accretion: edd * bhMass * 2.2e-8, // massas solares por ano (eficiência 10%)
    hawking: 6.17e-8 / bhMass,
    density: (3 * bhMass * MSUN_KG) / (4 * Math.PI * (rs * LY_M) ** 3),
    lifetime: 2.1e67 * bhMass ** 3, // anos, evaporação de Hawking
  };

  // ---- Parâmetros visuais ----
  const visual = {
    kind: { S: 0, SB: 0, E: 1, S0: 2, Irr: 3, R: 4 }[f],
    arms: o.arms ?? (stage > 0.75 && rng() < 0.3 ? 5 : rng.pick([2, 2, 2, 2, 3, 3, 4])),
    pitch: (7 + 25 * stage) * Math.PI / 180 * rng.range(0.85, 1.15),
    bar: f === 'SB' ? rng.range(0.16, 0.36) : 0.05,
    sharp: rng.range(1.2, 4), floc: rng.range(0.15, 1) * (0.5 + stage), wind: rng() < 0.5 ? -1 : 1,
    dust: f === 'S0' ? 0.25 : f === 'Irr' ? 0.45 : rng.range(0.5, 1.2),
    hii: f === 'S0' ? 0 : Math.min(1.4, 0.25 + 0.35 * Math.log10(1 + sfr * 4)) * rng.range(0.6, 1.4),
    height: f === 'Irr' ? rng.range(0.022, 0.045) : f === 'S0' ? 0.018 : rng.range(0.006, 0.012),
    warp: disc ? rng.range(-0.05, 0.05) * (rng() < 0.4 ? 2 : 0.6) : 0,
    bulge, bulgeQ: f === 'E' ? 1 - ellip : rng.range(0.6, 0.85),
    shells: f === 'E' && rng() < 0.35 ? rng.range(0.04, 0.12) : 0,
    puff: f === 'Irr' ? rng.range(0.03, 0.085) : 0,
  };

  const kg = baryons * MSUN_KG;
  const res = inventory(kg, z, makeRng(hash(g.seed, 0x90fd)));
  const fromEarth = relative(g.pos, EARTH);
  d = {
    name: o.name ?? makeName(makeRng(hash(g.seed, 0x7a3e)), f), code: o.name ? 'GT J0000+0000-HOME' : designation(fromEarth, g.seed),
    hubble, family: FAMILY_NAME[f], stars, gas, dust, baryons, halo, total, starCount, age, sfr, z, lum, absMag, bv,
    velocity, diameter: 2 * g.R, bh, visual, resources: res.list, price: res.total, earthDistance: len(fromEarth),
  };
  memo.set(g, d);
  return d;
}

/** Magnitude aparente para um observador a `ly` anos-luz. */
export const apparentMag = (d, ly) => d.absMag + 5 * Math.log10(Math.max(ly, 1e-9) / 3.26156 / 10);
