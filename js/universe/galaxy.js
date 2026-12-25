// Geração de cada galáxia em duas etapas:
//  makeGalaxy  -> dados leves (tipo, massa, tamanho, cor), usados para dezenas de milhares de pontos
//  describe    -> ficha técnica completa, calculada só quando alguém olha para ela
import { MSUN_KG, RS_LY_PER_MSUN, LY_M } from '../config.js';
import { hash, makeRng } from '../core/rng.js';
import { makeName, designation } from './names.js';
import { inventory } from './resources.js';
import { relative, len, offset, EARTH } from './position.js';
import { sky, frame } from './sky.js';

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
  return { id, level, seed, pos, logM, family, R, colors: linear, color: mixC, quat: over.quat ?? orientation(rng), over };
}

export const makeGalaxy = (level, seed, pos, id) => build(level, seed, pos, id);

// ---- Via Láctea: posição e orientação reais em relação ao Sol, que está no centro do universo observável ----
const MW = (() => {
  const gc = sky(266.405, -28.936).u, pole = sky(192.8595, 27.1283).u, side = [pole[1] * gc[2] - pole[2] * gc[1], pole[2] * gc[0] - pole[0] * gc[2], pole[0] * gc[1] - pole[1] * gc[0]];
  const bar = gc.map((x, i) => -Math.cos(0.47) * x + Math.sin(0.47) * side[i]); // a barra faz ~27° com a linha Sol-centro
  return { pos: offset(EARTH, gc.map((x) => x * 26670)), quat: frame(bar, pole) };
})();
let home = null;
export const makeMilkyWay = () => home ??= build(0, 0x4d57, MW.pos, '0.0.0.0.0', {
  logM: Math.log10(5.4e10), family: 'SB', R: 52000, quat: MW.quat, est: new Set(['spin']), con: 'Sagitário (centro)',
  colors: { core: [1, 0.83, 0.58], disk: [0.86, 0.76, 0.62], arm: [0.5, 0.68, 1], hii: [1, 0.36, 0.5] },
  rec: { name: 'Via Láctea', alias: 'Milky Way, Sagittarius A*, Sgr A*', hubble: 'SBbc', ms: 5.4e10, gas: 1.1e10, total: 1.2e12, sfr: 1.9, age: 13.6, vrot: 229, mv: -20.9, bh: 4.3e6, edd: 1e-8, spin: 0.9, jets: false, stars: 2e11,
    v: { arms: 4, pitch: 0.21 * 180 / Math.PI, bar: 0.3, wind: 1, floc: 0.45, dust: 0.9, bulge: 0.16 }, bhName: 'Sagittarius A*', bhNote: 'Fotografado pelo Event Horizon Telescope em 2022.', source: 'Revisão de Bland-Hawthorn e Gerhard (2016) e GRAVITY',
    note: 'A nossa galáxia. O Sol fica a 26,7 mil anos-luz do centro, em um pequeno ramo entre dois braços.' },
});

/** Galáxia do Atlas: dados observados têm prioridade, o modelo preenche o resto. */
export function makeRealGalaxy(o) {
  const r = o.rec, [core, disk, arm, hii] = r.pal;
  return build(o.level, o.seed, o.pos, o.id, { ...o, family: r.fam, R: r.kly * 500, colors: { core, disk, arm, hii } });
}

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
  const rng = makeRng(hash(g.seed, 0x51ab)), o = g.over, r = o.rec ?? {}, f = g.family;
  const stars = 10 ** g.logM, real = !!o.rec;

  // ---- Forma ----
  const stage = rng(); // 0 = braços fechados e bojo grande (a); 1 = braços abertos (d)
  const disc = f !== 'E';
  const ellip = rng.range(0, 0.7);
  const hubble = r.hubble ?? {
    S: 'S' + pick(['a', 'ab', 'b', 'bc', 'c', 'cd', 'd'], stage),
    SB: 'SB' + pick(['a', 'ab', 'b', 'bc', 'c', 'cd', 'd'], stage),
    E: (g.logM > 11.75 ? 'cD ' : g.logM < 8.9 ? 'dE' : 'E') + (g.logM > 11.75 ? '' : Math.round(ellip * 10)),
    S0: 'S0' + pick(['⁻', '', '⁺'], stage), Irr: g.logM < 8.9 ? 'dIrr' : 'Irr', R: '(R)S' + pick(['a', 'b', 'c'], stage),
  }[f].trim();
  const bulge = { S: 0.42 - 0.34 * stage, SB: 0.38 - 0.3 * stage, E: 1, S0: rng.range(0.4, 0.65), Irr: 0.03, R: rng.range(0.15, 0.35) }[f];

  // ---- Matéria ---- (os sorteios acontecem sempre, para que a sequência não dependa dos dados reais)
  const gasRatio = { S: 0.1 + 0.35 * stage, SB: 0.1 + 0.3 * stage, E: 0.01, S0: 0.03, Irr: 1.1, R: 0.35 }[f];
  const gasGuess = stars * gasRatio * Math.exp(rng.gauss() * 0.4) * 10 ** (-0.25 * (g.logM - 10)), gas = r.gas ?? gasGuess;
  const zGuess = Math.min(3.2, 10 ** (0.32 * (g.logM - 10.6) + rng.gauss() * 0.12)) * (f === 'E' ? 1.15 : 1), z = r.zsun ?? zGuess;
  const dust = gas * 0.008 * z;
  const baryons = stars + gas + dust;
  const haloGuess = stars * 22 * 10 ** (Math.abs(g.logM - 10.6) * 0.42) * Math.exp(rng.gauss() * 0.15);
  const halo = r.total ? r.total - baryons : haloGuess, total = baryons + halo;
  const starCount = Math.max(1, Math.round(r.stars ?? stars / { E: 0.36, S0: 0.38, S: 0.42, SB: 0.42, R: 0.44, Irr: 0.4 }[f]));
  const ageGuess = f === 'E' || f === 'S0' ? rng.range(11.2, 13.5) : f === 'Irr' ? rng.range(2.5, 12) : rng.range(8, 13.4), age = r.age ?? ageGuess;
  const sfrGuess = (f === 'E' ? 0.002 : f === 'S0' ? 0.05 : 1) * 0.6 * (gas / 1e9) ** 0.85 * Math.exp(rng.gauss() * 0.5), sfr = r.sfr ?? sfrGuess;
  const ml = f === 'E' ? 3.6 : f === 'S0' ? 2.9 : f === 'Irr' ? 0.8 : 2.4 - 1.1 * stage;
  const lum = r.mv != null ? 10 ** (0.4 * (4.83 - r.mv)) : stars / ml;
  const absMag = 4.83 - 2.5 * Math.log10(lum);
  const bv = f === 'E' ? rng.range(0.88, 1) : f === 'S0' ? rng.range(0.82, 0.93) : f === 'Irr' ? rng.range(0.28, 0.48) : 0.85 - 0.38 * stage;
  const velocity = r.vrot ?? (f === 'E' ? 200 * (stars / 1e11) ** 0.25 : 215 * (baryons / 7e10) ** 0.25); // Faber-Jackson / Tully-Fisher

  // ---- Buraco negro supermassivo ----
  const bhGuess = Math.max(2e4, 4.6e-3 * (stars * Math.max(bulge, 0.03)) ** 1.0 * (stars / 1e11) ** 0.17 * Math.exp(rng.gauss() * 0.75));
  const spinGuess = Math.min(0.998, 0.25 + 0.75 * rng() ** 0.6);
  const roll = rng(), fuel = rng();
  // Fração de Eddington: a maioria dorme, uma minoria é o motor mais brilhante do universo.
  const eddGuess = roll < 0.62 ? 10 ** rng.range(-8, -5) : roll < 0.8 ? 10 ** rng.range(-5, -2.6) : roll < 0.94 ? 10 ** rng.range(-2.6, -0.9) : 10 ** rng.range(-0.9, 0.15);
  const none = r.bh === null, bhMass = none ? 1 : r.bh ?? bhGuess, spin = r.spin ?? spinGuess, edd = none ? 1e-12 : r.edd ?? (real ? 1e-7 : eddGuess);
  const bhLum = edd * 3.2e4 * bhMass; // em luminosidades solares
  const status = r.status ?? (edd < 1e-5 ? 'Quiescente' : edd < 2.5e-3 ? 'LINER (atividade fraca)' : bhLum > 1e12 ? 'Quasar' : 'Núcleo Seyfert');
  const active = edd >= 1e-5 || !!r.jets;
  const jets = real ? !!r.jets : edd >= 2.5e-3 ? fuel < 0.72 : active && fuel < 0.45;
  const jetGuess = jets ? rng.range(0.7, 2.4) : 0, v = r.v ?? {};
  const rs = none ? g.R * 1e-7 : RS_LY_PER_MSUN * bhMass; // sem buraco negro: só uma distância mínima segura do centro
  const bh = {
    none, name: r.bhName, note: r.bhNote, mass: bhMass, spin, edd, lum: bhLum, status, active, jets, rs, iscoRs: isco(spin),
    jetLen: jets ? Math.max(v.jet?.len ?? 0, (v.lobe?.dist ?? 0)) || jetGuess : 0, // em raios da galáxia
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
    arms: stage > 0.75 && rng() < 0.3 ? 5 : rng.pick([2, 2, 2, 2, 3, 3, 4]),
    pitch: (7 + 25 * stage) * rng.range(0.85, 1.15), // graus
    bar: f === 'SB' ? rng.range(0.16, 0.36) : 0.05,
    sharp: rng.range(1.2, 4), floc: rng.range(0.15, 1) * (0.5 + stage), wind: rng() < 0.5 ? -1 : 1,
    dust: f === 'S0' ? 0.25 : f === 'Irr' ? 0.45 : rng.range(0.5, 1.2),
    hii: f === 'S0' ? 0 : Math.min(1.4, 0.25 + 0.35 * Math.log10(1 + sfr * 4)) * rng.range(0.6, 1.4),
    height: f === 'Irr' ? rng.range(0.022, 0.045) : f === 'S0' ? 0.018 : rng.range(0.006, 0.012),
    warp: disc ? rng.range(-0.05, 0.05) * (rng() < 0.4 ? 2 : 0.6) : 0,
    bulge, bulgeQ: f === 'E' ? 1 - ellip : rng.range(0.6, 0.85),
    shells: f === 'E' && rng() < 0.35 ? rng.range(0.04, 0.12) : 0,
    puff: f === 'Irr' ? rng.range(0.03, 0.085) : 0,
    cusp: 1, glow: 1, disc: 1, grains: 60000,
    ring: f === 'R' ? [0.66, 0.075, 1, 0] : [0, 1, 0, 0], inner: 0.3, innerLight: 0.3, spokes: 0.12, // [raio, largura, luz, poeira]
    spot: [0, 0, 1, 0], jet: jets ? { len: jetGuess, width: 1, gain: 1 } : null, lobe: jets ? { dist: jetGuess, size: 0.22, gain: 1 } : null,
  };
  if (real) {
    Object.assign(visual, { warp: 0, shells: 0, lobe: null, jet: null }, v);
    if (v.kind === 2 || f === 'E') visual.puff = 0;
  }
  visual.bulgeSize ??= 0.05 + visual.bulge * 0.17;
  visual.pitch *= Math.PI / 180;
  visual.glare = none ? 0 : Math.max(0, Math.min(1.4, (Math.log10(bhLum) - 11.3) / 2.2)); // quasares ofuscam a galáxia
  visual.extent = Math.max(1, (visual.jet?.len ?? 0) * 1.05, visual.lobe ? visual.lobe.dist + visual.lobe.size * 1.6 : 0);
  visual.view = v.view ?? (visual.jet ? 2.4 : 1.8);

  // Na ficha de objetos reais, tudo que não veio de observação aparece como estimativa.
  let est = null;
  if (real) {
    est = new Set(['bv', 'halo', 'dust', 'starCount', 'diskTemp', 'accretion', 'jetSpeed', ...(o.est ?? [])].filter((k) => !(k === 'halo' && r.total) && !(k === 'starCount' && r.stars)));
    for (const [k, x] of [['gas', r.gas], ['age', r.age], ['sfr', r.sfr], ['z', r.zsun], ['velocity', r.vrot], ['lum', r.mv], ['total', r.total], ['bh', r.bh], ['spin', r.spin], ['edd', r.edd]]) if (x === undefined || x === null && k !== 'bh') est.add(k);
  }

  const kg = baryons * MSUN_KG;
  const res = inventory(kg, z, makeRng(hash(g.seed, 0x90fd)));
  const fromEarth = relative(g.pos, EARTH);
  d = {
    name: r.name ?? makeName(makeRng(hash(g.seed, 0x7a3e)), f), code: real ? r.alias.split(', ')[0] || r.hubble : designation(fromEarth, g.seed), alias: r.alias ?? '',
    hubble, family: r.kind ?? FAMILY_NAME[f], stars, gas, dust, baryons, halo, total, starCount, age, sfr, z, lum, absMag, bv,
    velocity, dispersion: r.dispersion ?? f === 'E', diameter: 2 * g.R, half: r.half, bh, visual, resources: res.list, price: res.total, earthDistance: len(fromEarth),
    real, est, con: o.con, note: r.note, source: r.source ?? (real ? 'Compilação do jogo a partir da literatura' : null), zMeasured: r.z, hideLight: r.noLum,
  };
  memo.set(g, d);
  return d;
}

/** Magnitude aparente para um observador a `ly` anos-luz. */
export const apparentMag = (d, ly) => d.absMag + 5 * Math.log10(Math.max(ly, 1e-9) / 3.26156 / 10);
