// Atlas: transforma os registros fixos de js/data em galáxias do jogo, na posição e orientação reais.
import { UNIVERSE_RADIUS } from '../config.js';
import { hash } from '../core/rng.js';
import { FAMOUS } from '../data/famous.js';
import { LOCAL_GROUP } from '../data/local-group.js';
import { comovingDistance } from './cosmology.js';
import { makeRealGalaxy, makeMilkyWay } from './galaxy.js';
import { EARTH, offset } from './position.js';
import { add, cross, frame, sky } from './sky.js';

export const GROUPS = {
  mw: 'Via Láctea e satélites', m31: 'Andrômeda, Triângulo e satélites', lg: 'Grupo Local: isoladas e periferia', near: 'Galáxias célebres',
  giant: 'Gigantes', bh: 'Buracos negros extremos e quasares', edge: 'Fronteira do universo',
};
export const CON = { And: 'Andrômeda', Ant: 'Máquina Pneumática', Aqr: 'Aquário', Boo: 'Boieiro', Cam: 'Girafa', Car: 'Quilha', Cas: 'Cassiopeia', Cen: 'Centauro', Cep: 'Cefeu', Cet: 'Baleia', Cnc: 'Câncer', Col: 'Pomba',
  Com: 'Cabeleira de Berenice', Crt: 'Taça', CVn: 'Cães de Caça', Cyg: 'Cisne', Dor: 'Dourado', Dra: 'Dragão', Eri: 'Erídano', For: 'Fornalha', Gru: 'Grou', Her: 'Hércules', Hor: 'Relógio', Hya: 'Hidra', Hyi: 'Hidra Macho',
  Lac: 'Lagarto', Leo: 'Leão', LMi: 'Leão Menor', Lyn: 'Lince', Oct: 'Oitante', Pav: 'Pavão', Peg: 'Pégaso', Per: 'Perseu', Phe: 'Fênix', Pic: 'Pintor', PsA: 'Peixe Austral', Psc: 'Peixes', Ret: 'Retículo', Scl: 'Escultor',
  Ser: 'Serpente', Sex: 'Sextante', Sgr: 'Sagitário', Tri: 'Triângulo', Tuc: 'Tucano', UMa: 'Ursa Maior', UMi: 'Ursa Menor', Vir: 'Virgem', Ari: 'Áries', Ind: 'Índio',
  Aps: 'Ave-do-Paraíso', Aql: 'Águia', Ara: 'Altar', Aur: 'Cocheiro', Cae: 'Buril', Cap: 'Capricórnio', Cha: 'Camaleão', Cir: 'Compasso', CMa: 'Cão Maior', CMi: 'Cão Menor', CrA: 'Coroa Austral', CrB: 'Coroa Boreal', Cru: 'Cruzeiro do Sul',
  Crv: 'Corvo', Del: 'Delfim', Equ: 'Cavalo Menor', Gem: 'Gêmeos', Lep: 'Lebre', Lib: 'Balança', Lup: 'Lobo', Lyr: 'Lira', Men: 'Mesa', Mic: 'Microscópio', Mon: 'Unicórnio', Mus: 'Mosca', Nor: 'Esquadro', Oph: 'Ofiúco', Ori: 'Órion',
  Pup: 'Popa', Pyx: 'Bússola', Sco: 'Escorpião', Sct: 'Escudo', Sge: 'Flecha', Tau: 'Touro', Tel: 'Telescópio', TrA: 'Triângulo Austral', Vel: 'Vela', Vol: 'Peixe Voador', Vul: 'Raposa' };

const RAD = Math.PI / 180, LY_PER_PC = 3.26156;
/** Orienta a galáxia para que, vista da Terra, tenha a inclinação e o ângulo de posição observados. */
function orient(r, s) {
  const onSky = (pa) => add([Math.cos(pa * RAD), s.n], [Math.sin(pa * RAD), s.e]);
  if (r.axis) { const z = add([-Math.cos(r.axis.los * RAD), s.u], [Math.sin(r.axis.los * RAD), onSky(r.axis.pa)]); return frame(onSky(r.axis.pa + 90), z); }
  const i = (r.inc ?? 0) * RAD, major = onSky(r.pa ?? 0), nearSide = onSky((r.pa ?? 0) + 90 * (r.near ?? 1));
  const z = add([-Math.cos(i), s.u], [-Math.sin(i), nearSide]), y = cross(z, major), t = (r.twist ?? r.v?.twist ?? 0) * RAD;
  return frame(add([Math.cos(t), major], [Math.sin(t), y]), z);
}

const PAL_OLD = [[1, 0.88, 0.7], [0.96, 0.86, 0.74], [0.8, 0.84, 1], [1, 0.4, 0.5]], PAL_IRR = [[1, 0.9, 0.76], [0.72, 0.8, 1], [0.52, 0.7, 1], [1, 0.36, 0.5]];
const CLASS = { dSph: ['E', 'Anã esferoidal', 'dSph'], UFD: ['E', 'Anã ultratênue', 'dSph (UFD)'], dE: ['E', 'Elíptica anã', 'dE'], dIrr: ['Irr', 'Anã irregular', 'dIrr'] };

/** Converte um registro do Local Volume Database para o formato dos registros curados. */
function fromLvdb(r) {
  const [fam, kind, hubble] = CLASS[r.cls], irr = r.cls === 'dIrr', solar = r.mv == null ? 500 : 10 ** (0.4 * (4.83 - r.mv));
  const rh = r.rh * LY_PER_PC, sb = solar / (Math.PI * r.rh ** 2 * (1 - (r.e ?? 0.3))); // brilho superficial, sóis por parsec²
  const glow = Math.max(0.03, Math.min(1, 0.3 + 0.28 * Math.log10(sb))), q = Math.max(0.18, 1 - (r.e ?? 0.3));
  const notes = [r.doubt && 'Classificação incerta: pode ser um aglomerado estelar em vez de galáxia.', r.edge && 'Fica na borda do Grupo Local, e sua participação no grupo é discutida.',
    r.cls === 'UFD' && `Tão tênue que brilha como apenas ${Math.round(solar).toLocaleString('pt-BR')} sóis.`, NOTES[r.id]].filter(Boolean);
  return { id: r.id, g: r.g, name: r.name, alias: r.alias ?? '', con: r.con, fam, kind, hubble: r.id === 'm032' ? 'cE2' : hubble, ra: r.ra, dec: r.dec, mly: r.kpc * LY_PER_PC / 1000, kly: ARCMIN[r.id] ? ARCMIN[r.id] * 2.90888e-4 * r.kpc * LY_PER_PC : rh * (irr ? 3.4 : 6) / 1000, half: rh,
    inc: irr ? Math.acos(Math.min(1, q)) / RAD : 90, pa: r.pa ?? 0, ms: r.ms ? 10 ** r.ms : solar * 1.6, gas: r.hi ? 10 ** r.hi * 1.33 : 0, sfr: irr ? undefined : 0, mv: r.mv, vrot: r.sigma, dispersion: true, zsun: r.feh == null ? undefined : 10 ** r.feh,
    est: [ARCMIN[r.id] ? '' : 'diameter', r.ms ? '' : 'stars', irr && !r.hi ? 'gas' : ''], bh: null, ...(BH[r.id] ?? {}), note: notes.join(' '), source: 'Local Volume Database (Pace, 2025)', pal: irr ? PAL_IRR : PAL_OLD,
    v: irr ? { floc: 1, dust: 0.15, hii: r.id === 'ic0010' ? 1.2 : 0.5, height: 0.035, puff: 0.02, bulge: 0.02, bulgeSize: 0.05, glow: Math.max(0.35, glow) }
      : { bulgeQ: q, cusp: r.id === 'm032' ? 1 : r.cls === 'dE' ? 0.4 : 0, glow: r.cls === 'dE' ? 0.9 : glow * 0.6, grains: Math.round(Math.max(120, Math.min(60000, solar * 0.4))), plummer: r.cls !== 'dE' } };
}
/** Diâmetros aparentes medidos (minutos de arco, OpenNGC); nas demais anãs o tamanho deriva do raio de meia-luz. */
const ARCMIN = { m032: 7.74, ngc0205: 16.2, ngc0147: 9.4, ngc0185: 12.9, ngc6822: 15.5, ic1613: 16.2, ic0010: 6.8 };
const NOTES = {
  sagittarius1: 'Está sendo despedaçada pela Via Láctea: suas estrelas já formam uma corrente que dá a volta na nossa galáxia.', m032: 'Anã compacta e densa, talvez o núcleo que sobrou de uma galáxia maior devorada por Andrômeda.',
  ngc0205: 'O último objeto do catálogo Messier, muito próximo a Andrômeda no céu.', antlia2: 'Do tamanho da Grande Nuvem de Magalhães, mas milhares de vezes mais tênue. Só foi descoberta em 2018.', ngc6822: 'Descoberta por Barnard em 1884. Hubble provou com ela que havia galáxias além da nossa.',
  fornax1: 'A anã esferoidal mais brilhante depois de Sagitário, com seis aglomerados globulares.', ic0010: 'A única galáxia com surto de formação estelar do Grupo Local.', segue1: 'Uma das galáxias mais dominadas por matéria escura que se conhece, ou o abrigo de um buraco negro desproporcional.',
  leop: 'Descoberta em 2013 pelo gás, tem uma das composições mais primitivas já medidas.', andromeda19: 'Enorme e quase invisível: tem o tamanho de uma galáxia grande com o brilho de uma anã.', wlm: 'Isolada há bilhões de anos, preserva uma história quase sem interferências.', crater2: 'A quarta maior satélite da Via Láctea, invisível a olho nu e descoberta apenas em 2016.',
};
const BH = {
  m032: { bh: 2.5e6, edd: 1e-8, bhNote: 'Cerca de 2,5 milhões de sóis, medido pelo movimento das estrelas.' },
  ngc0205: { bh: null, bhNote: 'Só há limites superiores, de algumas dezenas de milhares de sóis.' },
  leo1: { bh: 3.3e6, edd: 1e-9, bhNote: '(3,3 ± 2) milhões de sóis em um estudo de 2021. O resultado é contestado por análises posteriores.' },
  segue1: { bh: 4.5e5, edd: 1e-9, bhNote: '(4,5 ± 1,5) × 10⁵ sóis em um modelo de 2025. Matéria escura sem buraco negro ainda é a explicação mais aceita.' },
};

function build(r) {
  const s = sky(r.ra, r.dec), ly = r.z != null ? comovingDistance(r.z) : r.mly * 1e6;
  const pos = offset(EARTH, s.u.map((x) => x * Math.min(ly, UNIVERSE_RADIUS * 0.999)));
  const logM = Math.log10(r.ms), level = r.g === 'bh' || r.g === 'edge' ? 5 : logM < 9.4 ? 0 : logM < 10.6 ? 1 : logM < 11.2 ? 2 : r.g === 'giant' ? 4 : 3;
  const est = new Set([...(r.est ?? []), ...(r.est2 ?? [])]);
  return makeRealGalaxy({ id: '@' + r.id, seed: hash(...[...r.id].map((c) => c.charCodeAt(0)), 0xa71a5), pos, level, logM, quat: orient(r, s), ly, est,
    view: { dir: s.u.map((x) => -x), up: s.n }, con: CON[r.con] ?? r.con, rec: r });
}

export const ATLAS = [...FAMOUS, ...LOCAL_GROUP.map(fromLvdb)].map(build);
const home = makeMilkyWay();
const order = Object.keys(GROUPS);
/** Lista completa da Bússola Estelar, na ordem de exibição. */
export const COMPASS = [{ g: home, group: 'mw' }, ...ATLAS.map((g) => ({ g, group: g.over.rec.g }))].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
export const MILKY_WAY = home;

const byId = new Map(ATLAS.map((g) => [g.id, g])), cells = new Map();
for (const g of ATLAS) {
  const f = 4 ** g.level, key = [g.level, ...g.pos.c.map((c) => Math.floor(c / f))].join();
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(g);
}
export const atlasIn = (k, x, y, z) => cells.get([k, x, y, z].join()) ?? [];
export const atlasById = (id) => byId.get(id) ?? null;
