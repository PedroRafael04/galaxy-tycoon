// Ficha técnica completa de uma estrela, calculada só quando alguém olha para ela.
import { hash, makeRng } from '../core/rng.js';
import { catalogOf, CATALOGS } from './names.js';
import { EARTH, relative, len } from '../universe/position.js';
import { habitable } from '../planet/physics.js';
import { isco, pairOf } from './binary.js';
import { bolometric, burnt, lifeMS, lifePost, lifeTotal, settling, M_NS, M_WD, starColor, visible } from './evolution.js';

const CLASSES = [['O', 52000, 31500], ['B', 31500, 10000], ['A', 10000, 7300], ['F', 7300, 5950], ['G', 5950, 5300], ['K', 5300, 3880], ['M', 3880, 2300]];
const letter = (T) => { const c = CLASSES.find((c) => T >= c[2]) ?? CLASSES[6]; return c[0] + Math.max(c[0] === 'O' ? 2 : 0, Math.min(9, Math.floor((c[1] - T) / (c[1] - c[2]) * 10))); };
const hue = (T) => (T < 3900 ? 'vermelha' : T < 5300 ? 'laranja' : T < 6000 ? 'amarela' : T < 7300 ? 'branco-amarelada' : T < 10000 ? 'branca' : T < 31500 ? 'branco-azulada' : 'azul');

const KIND = {
  ms: ['Sequência principal', 'Funde hidrogênio no núcleo, a fase mais longa e estável da vida.'], sub: ['Subgigante', 'O hidrogênio do núcleo acabou e a estrela começa a inchar.'],
  rgb: ['Ramo das gigantes vermelhas', 'O núcleo de hélio encolhe enquanto as camadas externas incham e esfriam.'], clump: ['Gigante que funde hélio', 'Voltou à estabilidade, agora transformando hélio em carbono e oxigênio.'],
  hb: ['Ramo horizontal', 'Estrela antiga e pobre em metais que funde hélio no núcleo.'], agb: ['Ramo assintótico das gigantes', 'Pulsa, perde massa em ventos de poeira e está perto do fim.'],
  carbon: ['Estrela de carbono', 'Trouxe carbono do interior para a superfície, e a fuligem tinge sua luz de vermelho-escuro.'], cepheid: ['Variável pulsante', 'Incha e encolhe em um ritmo regular, que revela seu brilho verdadeiro.'],
  bright: ['Gigante quente', 'Estrela massiva que já saiu ou está saindo da sequência principal.'], bsg: ['Supergigante azul', 'Estrela massiva e muito luminosa, de vida curta.'], ysg: ['Supergigante amarela', 'Fase rara e breve entre a supergigante azul e a vermelha.'],
  rsg: ['Supergigante vermelha', 'Uma das maiores estrelas possíveis. Explodirá em supernova.'], lbv: ['Variável azul luminosa', 'Instável e no limite do brilho possível, expele camadas inteiras em erupções.'], wr: ['Wolf-Rayet', 'Perdeu o hidrogênio externo em ventos violentos e expõe o interior escaldante.'],
  wd: ['Anã branca', 'Núcleo que restou de uma estrela como o Sol. Não funde mais nada, só esfria.'], ns: ['Estrela de nêutrons', 'Núcleo esmagado por uma supernova: mais massa que o Sol em uma esfera do tamanho de uma cidade.'],
  bh: ['Buraco negro estelar', 'O que sobrou de uma estrela com mais de 22 sóis. A gravidade é tanta que nem a luz escapa.'],
};
const LUM = { sub: 'IV', rgb: 'III', clump: 'III', hb: 'III', agb: 'II-III', cepheid: 'Ib', bright: 'III' };

function classify(st) {
  const { kind, T, L, period, magnetar } = st.s; if (st.sp) return st.sp;
  if (kind === 'bh') return st.s.acc ? 'Buraco negro com disco de acreção' : 'Buraco negro adormecido';
  if (kind === 'ns') return magnetar ? 'Magnetar' : period < 5 ? 'Pulsar' : 'Estrela de nêutrons';
  if (kind === 'wd') return `D${T > 40000 ? 'O' : T > 25000 ? 'B' : 'A'}${Math.max(1, Math.min(9, Math.round(50400 / T)))}`;
  if (kind === 'wr') return T > 150000 ? 'WO2' : T > 80000 ? `WC${Math.max(4, 9 - Math.floor((T - 80000) / 14000))}` : `WN${Math.max(3, 9 - Math.floor((T - 45000) / 6000))}`;
  if (kind === 'carbon') return `C-N${Math.max(4, Math.min(8, Math.round((3500 - T) / 170 + 3)))}`;
  if (kind === 'lbv') return `LBV ${letter(T)}`;
  if (kind === 'ms') return letter(T) + (st.feh < -1.2 ? 'VI' : 'V');
  return `${letter(T)} ${/sg$/.test(kind) ? (L > 1e5 ? 'Ia' : L > 4e4 ? 'Iab' : 'Ib') : LUM[kind]}`;
}
function title(st) {
  const { kind, T, m, magnetar, period } = st.s;
  if (kind === 'ms') return m > 8 ? `Estrela massiva ${hue(T)}` : T < 3900 ? 'Anã vermelha' : T < 7300 ? `Anã ${hue(T)}` : `Estrela ${hue(T)}`;
  if (kind === 'ns') return magnetar ? 'Magnetar' : period < 5 ? 'Pulsar' : 'Estrela de nêutrons';
  if (kind === 'rgb' || kind === 'clump') return `Gigante ${hue(T)}`;
  if (kind === 'agb') return 'Gigante vermelha pulsante'; if (kind === 'bright') return `Gigante ${hue(T)}`;
  if (st.sp === 'LBV/WN') return 'Variável azul luminosa';
  return KIND[kind][0];
}

/** Metais da superfície, em fração da massa de metais do Sol (Asplund et al., 2009). */
const METALS = [['Oxigênio', 0.43], ['Carbono', 0.177], ['Neônio', 0.094], ['Ferro', 0.096], ['Nitrogênio', 0.052], ['Magnésio', 0.053], ['Silício', 0.05], ['Enxofre', 0.023]];
/** Abaixo disto (sóis) a estrela inteira se mistura por convecção: não há um núcleo com composição própria. */
const MIXED = 0.35;
/** Quanto do hélio do núcleo já virou carbono e oxigênio, de 0 a 1, conforme a fase. */
function ashes(st) {
  const M = st.M0, u = (st.age - lifeMS(M)) / lifePost(M), x = !(u > 0 && u < 1) ? 0.5 : M >= M_WD ? u / 0.92 : (u - 0.8) / 0.16; return Math.max(0.02, Math.min(1, x));
}
/** Núcleo que funde hélio: o hélio diminui, o carbono cresce primeiro e o oxigênio depois. */
const helium = (y, Z) => { const c = (1 - Z) * y; return [['Hélio', 1 - Z - c], ['Carbono', c * (1 - 0.6 * y)], ['Oxigênio', c * 0.6 * y], ['Metais', Z]]; };
/** Fração da massa que está no núcleo já sem hidrogênio. */
const CORE = { sub: 0.12, bright: 0.18, cepheid: 0.2, bsg: 0.3, ysg: 0.32, rsg: 0.36, lbv: 0.55 };
/** A estrela inteira: hidrogênio, hélio e o resto, em massa. É aqui que se vê a idade. */
function whole(st, surface, core, X, Y, Z) {
  const { kind, m, L } = st.s, get = (l, n) => l.find((x) => x[0] === n)?.[1] ?? 0; let h, he;
  if (kind === 'ms') { const q = Math.min(X, burnt(st.M0, st.age) / m); h = X - q; he = Y + q; }
  else { const k = kind === 'wr' ? 0.97 : kind === 'rgb' ? Math.min(0.6, (0.14 + 0.11 * Math.log10(Math.max(1, L))) / m ** 0.6) : /clump|hb|agb|carbon/.test(kind) ? Math.min(0.75, (st.M0 < 2 ? 0.5 : 0.13 * m + 0.24) / m) : CORE[kind] ?? 0.2; h = get(surface, 'Hidrogênio') * (1 - k); he = get(surface, 'Hélio') * (1 - k) + get(core, 'Hélio') * k; }
  return [['Hidrogênio', h], ['Hélio', he], ['Elementos mais pesados', Math.max(0, 1 - h - he)]];
}
function chemistry(st) {
  const { kind, m, T } = st.s, Z = Math.min(0.06, 0.0134 * 10 ** st.feh), Y = 0.248 + 1.3 * Z, metals = (k = {}) => METALS.map(([n, x]) => [n, x * Z * (k[n] ?? 1)]);
  if (kind === 'bh') return { surface: [], core: [] };
  if (kind === 'ns') return { surface: [['Ferro da crosta', 0.98], ['Hidrogênio e hélio da atmosfera', 0.02]], core: [['Nêutrons', 0.92], ['Prótons', 0.055], ['Elétrons e múons', 0.025]] };
  if (kind === 'wd') { const bare = /^D[BOQZ]/.test(classify(st)); const light = m < 0.45; return { birth: 1 - Y - Z, all: [['Hidrogênio', bare ? 0 : 1e-4], ['Hélio', light ? 0.98 : 0.01], ['Elementos mais pesados', light ? 0.02 - (bare ? 0 : 1e-4) : 0.99 - (bare ? 0 : 1e-4)]], surface: bare ? [['Hélio', 0.985], ['Carbono e metais', 0.015]] : [['Hidrogênio', 0.9999], ['Hélio', 0.0001]], core: m > 1.05 ? [['Oxigênio', 0.6], ['Neônio', 0.3], ['Magnésio', 0.1]] : m < 0.45 ? [['Hélio', 1]] : [['Oxigênio', 0.6], ['Carbono', 0.39], ['Neônio', 0.01]] }; }
  const X = 1 - Y - Z; let surface = [['Hidrogênio', X], ['Hélio', Y], ...metals()], core;
  if (kind === 'wr') {
    const sp = classify(st); surface = /WO/.test(sp) ? [['Carbono', 0.55], ['Oxigênio', 0.27], ['Hélio', 0.17]] : /WC/.test(sp) ? [['Hélio', 0.5], ['Carbono', 0.4], ['Oxigênio', 0.09]] : /h/.test(sp) ? [['Hidrogênio', 0.4], ['Hélio', 0.585], ['Nitrogênio', 0.009]] : [['Hélio', 0.975], ['Nitrogênio', 0.015], ['Hidrogênio', 0.01]];
    core = /h/.test(sp) ? [['Hélio', 0.6], ['Hidrogênio', 0.39]] : [['Oxigênio', 0.55], ['Carbono', 0.35], ['Neônio', 0.08]];
  } else if (kind === 'ms') {
    const mixed = m < MIXED, h = mixed ? Math.max(0, X - burnt(st.M0, st.age) / m) : X * (1 - Math.min(1, st.age / lifeMS(st.M0)) ** 0.9); core = [['Hidrogênio', h], ['Hélio', 1 - Z - h], ['Metais', Z]];
    if (mixed) surface = [['Hidrogênio', h], ['Hélio', 1 - Z - h], ...metals()];
  }
  else if (kind === 'sub' || kind === 'rgb' || kind === 'bright') core = [['Hélio', 1 - Z], ['Metais', Z]];
  else if (/clump|hb|cepheid|bsg|ysg/.test(kind)) core = helium(ashes(st), Z);
  else if (kind === 'rsg' && ashes(st) < 0.98) core = helium(ashes(st), Z); else if (kind === 'lbv') core = [['Hélio', 1 - Z], ['Metais', Z]];
  else if (kind === 'rsg') core = [['Oxigênio', 0.55], ['Carbono', 0.3], ['Neônio', 0.15 - Z], ['Metais', Z]]; else core = [['Oxigênio', 0.6], ['Carbono', 0.4]];
  if (/rgb|clump|agb|rsg|ysg|cepheid/.test(kind)) surface = [['Hidrogênio', 0.97 - Y - Z], ['Hélio', Y + 0.03], ...metals({ Nitrogênio: 2.6, Carbono: 0.65 })]; // dragagem traz cinzas do ciclo CNO
  if (kind === 'carbon') surface = [['Hidrogênio', 0.95 - Y - Z], ['Hélio', Y + 0.035], ...metals({ Carbono: 3.4 })];
  if (st.exotic) surface = [['Hidrogênio', 0.73], ['Hélio', 0.25], ['Estrôncio', 0.003], ['Hólmio', 0.0021], ['Césio', 0.0014], ['Neodímio', 0.001], ['Ferro', 0.0001]];
  return { mixed: kind === 'ms' && m < MIXED, birth: X, all: whole(st, surface, core, X, Y, Z), surface: surface.filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]), core: core.filter((x) => x[1] > 1e-6).sort((a, b) => b[1] - a[1]) };
}

/** O que só um buraco negro tem. Distâncias em km. */
function hole(st) {
  const { m, spin, acc, L } = st.s, rs = 2.95325 * m; return { rs, spin, acc, L, isco: rs * isco(spin), photon: rs * 1.5, shadow: rs * 5.196, hawking: 6.17e-8 / m, life: 2.1e67 * m ** 3, diskT: acc ? 2.2e7 * (acc / m) ** 0.25 : null, since: st.age - lifeTotal(st.M0), birth: st.M0 };
}
/** A dupla, do ponto de vista de uma das estrelas. */
function describePair(st, p) {
  const { a, b, sep, e } = p, other = a === st ? b : a, m = a.s.m + b.s.m, R = Math.max(...[a, b].map((s) => s.s.R)), dead = [a, b].filter((s) => ['wd', 'ns', 'bh'].includes(s.s.kind)), bh = [a, b].find((s) => s.s.kind === 'bh');
  const kind = bh ? (bh.s.acc ? 'Binária de raios X' : dead.length > 1 ? 'Dupla de restos estelares' : 'Binária com buraco negro adormecido') : sep * 215 < R * 6 ? 'Binária cerrada, com as estrelas quase se tocando' : sep < 1.5 ? 'Binária próxima' : sep < 20 ? 'Binária de distância média' : 'Binária afastada';
  return { kind, other, letter: a === st ? 'A' : 'B', sep, e, peri: sep * (1 - e), apo: sep * (1 + e), days: p.days, fromCenter: sep * other.s.m / m, massShare: other.s.m / m, real: p.real, now: Math.hypot(...p.d) * 63241.1 };
}

const memo = new WeakMap();
export function describeStar(st) {
  let d = memo.get(st); if (d) return d;
  const { kind, m, L, R, T, period, magnetar } = st.s, rng = makeRng(hash(st.seed, 0xd0c)), f = Math.min(1, st.age / lifeMS(st.M0)), dead = kind === 'wd' || kind === 'ns' || kind === 'bh', pair = pairOf(st), big = !dead && !['ms', 'sub', 'wr', 'bright', 'hb'].includes(kind);
  const fast = m > 1.35 ? rng.range(20, 260) * (kind === 'ms' ? 1 : 0.35) : 0, spin = kind === 'bh' ? 2 * Math.PI * 2.95325 * m / 299792 * (1 + Math.sqrt(1 - st.s.spin ** 2)) / Math.max(0.01, st.s.spin) / 86400 : kind === 'ns' ? period / 86400 : kind === 'wd' ? rng.range(0.1, 3) : fast && !big ? 50.6 * R / fast : big ? 50.6 * R / rng.range(1.5, 7) : 25.4 * Math.sqrt(Math.max(0.02, st.age) / 4.57) * Math.max(0.12, m) ** -1 * rng.range(0.85, 1.15);
  const rotation = { sol: 25.38, vega: 0.68, altair: 0.32, achernar: 1.46, regulus: 0.66, betelgeuse: 13140, proximacentauri: 89.8, siriusb: 0.1, barnardsstar: 142 }[st.id.split('*')[1]] ?? spin;
  const Mv = st.Mv ?? 4.83 - 2.5 * Math.log10(visible(L, T)), rs = 2.95325 * m / (R * 695700), esc = rs > 1e-3 ? 299792 * Math.sqrt(Math.min(1, rs)) : 617.5 * Math.sqrt(m / R), oblate = { achernar: 0.26, vega: 0.16, altair: 0.2, regulus: 0.24 }[st.id.split('*')[1]] ?? (m > 1.35 && !big && !dead ? 0.22 * Math.min(1, (50.6 * R / rotation) / (437 * Math.sqrt(m / R))) ** 2 : 0);
  const left = Math.max(0, lifeTotal(st.M0) - st.age), peak = 2.898e6 / T;
  const fate = dead ? (kind === 'bh' ? 'Evaporar pela radiação de Hawking, muito depois de a última estrela se apagar' : kind === 'wd' ? 'Esfriar por trilhões de anos até virar uma anã negra' : 'Perder rotação e esfriar no escuro') : st.M0 < 0.4 ? 'Anã branca de hélio, daqui a centenas de bilhões de anos ou mais' : st.M0 < M_WD ? 'Nebulosa planetária e anã branca' : st.M0 < M_NS ? 'Supernova e estrela de nêutrons' : 'Supernova ou colapso direto em buraco negro';
  const est = new Set(st.est ?? []), forming = kind === 'ms' && !st.real && st.age < settling(m);
  d = {
    name: st.name ?? `${catalogOf((pair?.a ?? st).s)} ${st.tag}${pair ? (pair.a === st ? ' A' : ' B') : ''}`, catalog: st.name ? null : CATALOGS[catalogOf((pair?.a ?? st).s)], pair: pair && describePair(st, pair), hole: kind === 'bh' ? hole(st) : null, title: title(st), cls: classify(st), stage: forming ? 'Pré-sequência principal' : KIND[kind][0], about: forming ? 'Estrela recém-nascida: ainda se contrai até firmar a fusão do hidrogênio. O jogo já a mostra com o brilho e o tamanho que ela terá ao terminar.' : st.sp && kind === 'bright' ? KIND.bright[1] : KIND[kind][1], color: starColor(T, kind), hue: kind === 'carbon' ? 'vermelho-escura' : hue(T),
    mass: m, radius: R, km: R * 695700, T, L, Mv, age: st.age, left, dead, feh: st.feh, bv: kind === 'ns' ? null : Math.max(-0.33, Math.min(5, T > 9500 ? -0.33 + 2900 / T : 7090 / (T + 0) - 0.57 + (T < 4000 ? (4000 - T) / 1800 : 0))),
    density: 1.41 * m / R ** 3, gravity: 27.94 * m / R ** 2, escape: esc, rotation, oblate, coreT: dead ? (kind === 'wd' ? 1.2e7 * (L / 1e-3) ** 0.285 : 1e8) : big ? (kind === 'rgb' ? 6e7 : 1.7e8) : kind === 'wr' ? 2.5e8 : 15.7e6 * m ** (m < 1 ? 0.5 : 0.3),
    peak, band: peak < 10 ? 'raios X' : peak < 121 ? 'ultravioleta extremo' : peak < 380 ? 'ultravioleta' : peak < 450 ? 'violeta' : peak < 495 ? 'azul' : peak < 570 ? 'verde' : peak < 590 ? 'amarelo' : peak < 620 ? 'laranja' : peak < 750 ? 'vermelho' : 'infravermelho',
    zone: kind === 'ns' || kind === 'bh' ? null : [habitable(st.s).a.hot, habitable(st.s).a.cold], field: kind === 'ns' ? (magnetar ? rng.range(5e10, 2e11) : period < 0.02 ? rng.range(1e4, 8e4) : rng.range(5e7, 1e9)) : null, fuel: dead ? 'nenhuma' : big && kind !== 'rgb' ? 'hélio e hidrogênio em camadas' : kind === 'rgb' ? 'hidrogênio em camada' : m > 1.3 ? 'hidrogênio (ciclo CNO)' : 'hidrogênio (cadeia próton-próton)',
    fate, chem: chemistry(st), fromEarth: len(relative(st.pos, EARTH)), fromCore: len(st.rel), est, real: !!st.real, bol: bolometric(T), phase: kind === 'ms' ? f : null,
  };
  memo.set(st, d); return d;
}
/** Magnitude aparente a `ly` anos-luz. */
export const starMag = (d, ly) => d.Mv + 5 * Math.log10(Math.max(ly, 1e-12) / 32.6156);
export const KINDS = KIND;
