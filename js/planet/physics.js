// Física simplificada dos corpos de um sistema: tamanho, temperatura, atmosfera e classe.
// As classes seguem a ideia do Space Engine: composição (ferro, carbono, rocha, água, gás) + tamanho + temperatura + líquido.
//
// Tudo na ficha de um mundo sai de uma cadeia só, para nunca se contradizer:
//   estrela → idade do corpo (sempre menor que a dela) → luz recebida → pode ter ar? pode ter mar? → pressão → temperatura → classe → vida.
// Regras que os testes conferem em milhares de mundos: ver `weather`, `AGES` e `habitable`.
import { hash, makeRng } from '../core/rng.js';

export const AU_LY = 1 / 63241.1, KM_LY = 1 / 9.4607e12, EARTH_KM = 6371, EARTH_KG = 5.972e24, JUP = 317.83;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Temperatura de equilíbrio (K) a `a` UA de uma estrela de luminosidade L, com albedo A. */
export const equilibrium = (L, a, A = 0.3) => 278.5 * L ** 0.25 / Math.sqrt(a) * (1 - A) ** 0.25;
/** Raio (Terras) de um corpo sólido, conforme do que ele é feito. */
export const solidRadius = (M, bulk) => ({ ferria: 0.8, carbonia: 1.06, terra: 1, aquaria: 1.24, ice: 1.33 }[bulk] ?? 1) * (M < 0.0709 ? 1.17 * Math.cbrt(M) : M ** 0.274); // os pequenos quase não se comprimem: densidade constante, como a da Lua
/** Raio (Terras) de um planeta com envelope de gás. Os muito quentes incham. */
export function gasRadius(M, Teq, k = 0.5) {
  const r = M < 130 ? 0.82 * M ** 0.56 * (0.88 + 0.28 * k) : 12.2 * (M / JUP) ** (M > JUP ? -0.045 : 0.06) * (0.94 + 0.12 * k);
  return r * (1 + 0.38 * clamp((Teq - 900) / 1500) * clamp((M - 12) / 60));
}
/** Massa (Terras) a partir do raio, para planetas que só têm o raio medido. */
export const massFrom = (R) => (R < 1.55 ? R ** 3.65 : R < 11 ? (R / 0.82) ** (1 / 0.56) * 0.95 : JUP);
export const escapeV = (M, R) => 11.186 * Math.sqrt(M / R);
/** Um corpo segura uma atmosfera se a gravidade vence a luz que recebe (a "linha costeira cósmica" de Zahnle e Catling). */
export const holdsAir = (M, R, light) => light / (7.5e-4 * escapeV(M, R) ** 4);
/** Aquecimento pelo efeito estufa: fator sobre a temperatura de equilíbrio. */
export const greenhouse = (P, k = 1) => (1 + 0.63 * k * P ** 0.62) ** 0.25;
/** O inverso: pressão (bar) que leva um corpo de equilíbrio Te até a temperatura T. */
export const pressureFor = (T, Te, k = 1) => (T <= Te ? 0 : (((T / Te) ** 4 - 1) / (0.63 * k)) ** (1 / 0.62));

/** Pressão (bar) em que o gás carbônico congela (ou vira líquido, acima de 217 K). O que passa dela cai e deixa o ar. */
export const co2Frost = (T) => (T > 304 ? 1e3 : T > 216.6 ? 5.18 * Math.exp(2000 * (1 / 216.6 - 1 / T)) : 10 ** (6.81228 - 1301.679 / (T - 3.494)));
/** Pressão (bar) do vapor que a rocha derretida solta, conforme a temperatura no ponto mais quente (aproximação de Miguel et al., 2011). */
export const rockVapor = (T) => 10 ** (T < 2500 ? -6 + 3.7 * clamp((T - 1500) / 1000, -0.3, 1) : -2.3 + 1.8 * clamp((T - 2500) / 700));
/** Acima disto (K) a rocha comum derrete por inteiro, e a superfície é um oceano de magma. */
export const MELT = 1350;

// ---- Zona habitável ----
// Limites de luz (Terra = 1) de Kopparapu et al. (2014), que mudam com a cor da estrela: Vênus recente, estufa descontrolada, estufa máxima, Marte antigo.
const EDGES = { hot2: [1.776, 2.136e-4, 2.533e-8, -1.332e-11, -3.097e-15], hot: [1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15], cold: [0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16], cold2: [0.32, 5.547e-5, 1.526e-9, -2.874e-12, -5.011e-16] };
/** Zona habitável: { S: luz em cada limite, a: distância em UA }. `hot` e `cold` são os limites seguros; `hot2` e `cold2`, os otimistas. */
export function habitable({ kind, L, T }) {
  if (kind === 'ns' || kind === 'bh') return null; const t = clamp(T, 2600, 7200) - 5780, S = {}, a = {};
  for (const [k, c] of Object.entries(EDGES)) { S[k] = c[0] + c[1] * t + c[2] * t ** 2 + c[3] * t ** 3 + c[4] * t ** 4; a[k] = Math.sqrt(L / S[k]); } return { S, a };
}
/** Onde o corpo está em relação à zona: 'hot' (perto demais), 'mild' ou 'cold' (longe demais). Para mundos reais valem os limites otimistas. */
export const placeOf = (light, zone, loose = false) => (!zone ? (light > 1.1 ? 'hot' : light < 0.36 ? 'cold' : 'mild') : light > zone.S[loose ? 'hot2' : 'hot'] ? 'hot' : light < zone.S[loose ? 'cold2' : 'cold'] ? 'cold' : 'mild');

// ---- Idade ----
/**
 * Idades (bilhões de anos) que um mundo sólido precisa ter para cada coisa. Antes de `air`, a estrela jovem e os impactos arrancam a atmosfera.
 * A exceção é o vapor primordial: água e gás carbônico que saem do magma em volume enorme. Perto da estrela o vapor não vira chuva, prende o calor
 * e mantém o magma por até `magma` (Hamano et al., 2013); na zona habitável ele chove, e a crosta fecha em `crust`.
 */
export const AGES = { crust: 0.004, magma: 0.1, air: 0.6, sea: 1, microbes: 1.5, plants: 3.8 };
/**
 * Chance de um mundo com mar abrigar vida, de 0 a 1: { fit: quanto ele serve à vida como a conhecemos, microbes, complex }.
 *
 * O que vem da ciência é a ordem das coisas: água líquida, calor ameno, pressão, uma estrela calma e, acima de tudo, tempo. Na Terra os micróbios
 * vieram em poucas centenas de milhões de anos, e as plantas e os animais, só depois de 4 bilhões. O que ninguém sabe é com que frequência
 * isso se repete. O jogo escolhe um universo generoso: onde há mar e tempo, a vida quase sempre surge, e nos melhores mundos ela costuma ficar complexa.
 * @param w { T (K), P (bar), age (bilhões de anos), water (fração coberta), sunT (K da estrela) }
 */
export function lifeOdds({ T, P, age, water, sunT = 5700 }) {
  const s = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, p = Math.log10(P), since = (from, to) => clamp((age - from) / (to - from));
  const warm = s(254, 277, T) * (1 - s(304, 330, T)), press = s(-1.1, -0.4, p) * (1 - 0.8 * s(0.5, 1.5, p)); // ar rarefeito deixa passar a radiação; ar esmagador fecha o céu às plantas
  const star = sunT < 3900 ? 0.78 + 0.22 * s(2700, 3900, sunT) : 1 - 0.4 * s(6100, 7600, sunT), fit = warm * (0.3 + 0.7 * press) * star; // anãs vermelhas têm erupções; as estrelas quentes, muito ultravioleta
  const complex = age < AGES.plants || T < 262 || P > 12 ? 0 : fit * (0.38 + 0.57 * since(AGES.plants, 9)) * (water < 1 ? 1 : 0.55); // sem terra firme, faltam nutrientes no mar
  return { fit, complex, microbes: age < AGES.microbes ? 0 : Math.max(complex, (0.5 + 0.45 * since(AGES.microbes, 4)) * (0.55 + 0.45 * fit)) };
}
/** Quanto tempo depois da estrela (bilhões de anos) um corpo se forma. */
export function delay(b, rng) {
  if (b.kind === 'asteroid' || b.kind === 'comet' || b.kind === 'dwarf' || b.cls === 'captured') return rng.range(0.0008, 0.006); // sobras do disco: os mais velhos
  if (b.M > 45) return rng.range(0.001, 0.005); if (b.M > 2.5 && isGas(b.cls)) return rng.range(0.003, 0.012); // o gás do disco some em poucos milhões de anos
  return b.bulk === 'ice' ? rng.range(0.004, 0.03) : rng.range(0.015, 0.11); // rochosos: dezenas de milhões de anos de colisões
}
/** Estágio de um mundo sólido, em palavras. */
export const stageOf = (age, M) => (age < 0.03 ? 'Recém-nascido' : age < AGES.air ? 'Jovem, sob bombardeio de asteroides' : age < AGES.sea ? 'Jovem, com o ar ainda se formando' : age < 4 ? 'Maduro' : age < 8 ? 'De meia-idade' : 'Antigo');
/** Temperatura (K) que o calor interno sozinho manteria. */
export const innerHeat = (M, age, gas) => (gas ? (M > 45 ? 97 * (M / JUP) ** 0.5 : 45 * (M / 17) ** 0.35) * (4.5 / Math.max(0.05, age)) ** 0.28 : M > 1e-4 ? 32 * M ** 0.2 : 3);
const mixT = (a, b) => (a ** 4 + b ** 4 + 57) ** 0.25; // 57 = 2,7 K à quarta: nada fica mais frio que o fundo do universo
/** Temperatura no topo das nuvens de um planeta de gás. Longe da estrela, o calor interno não o tira do frio. */
export function gasTemp(b, zone, age) { const eq = b.Teq0 * (1 - b.A) ** 0.25, T = mixT(eq, innerHeat(b.M, age, true)); return placeOf(b.light, zone) === 'cold' ? Math.max(eq, Math.min(T, 235)) : T; }
/** Achatamento causado pela rotação (horas), dada a densidade em g/cm³. */
export const flattening = (hours, density) => Math.min(0.2, 8.717 / (hours * hours * density));

const GAS = new Set(['ammonia', 'water', 'clear', 'alkali', 'silicate', 'icegiant', 'neptunian', 'subneptune', 'puffy']);
export const isGas = (cls) => GAS.has(cls);
export const CLASSES = {
  molten: ['Protoplaneta derretido', 'Nasceu há pouco. Uma atmosfera esmagadora de vapor prende o calor dos impactos, e a rocha continua derretida debaixo das nuvens.'],
  hadean: ['Primordial', 'A crosta é nova, cortada por fendas de lava e crivada de impactos. A estrela jovem varre qualquer gás: ar e mares ainda vão demorar centenas de milhões de anos.'],
  hycean: ['Hiceânico', 'Um oceano morno e sem fim debaixo de um céu espesso de hidrogênio. É um tipo de mundo previsto em 2021, sem igual no Sistema Solar.'],
  lava: ['Mundo de lava', 'A superfície derrete sob o calor da estrela.'], mercurial: ['Rochoso calcinado', 'Sem ar para protegê-lo, torra de dia e congela à noite.'],
  selena: ['Rochoso sem ar', 'Superfície antiga, marcada por bilhões de anos de impactos.'], iron: ['Ferroso', 'Quase só o núcleo metálico, como se um choque gigante tivesse arrancado o manto.'],
  carbon: ['Carbonáceo', 'Mais carbono que oxigênio: crosta de grafite e carbetos, talvez com diamante no interior.'], venus: ['Mundo estufa', 'O dióxido de carbono prendeu o calor até a superfície virar um forno, sob nuvens que nunca se abrem.'],
  desert: ['Desértico', 'Tem ar, mas quase nenhuma água: dunas, cânions e tempestades de poeira.'], mars: ['Desértico frio', 'Ar rarefeito demais para água líquida. O que havia de água virou gelo.'],
  terra: ['Tipo Terra', 'Continentes, oceanos de água líquida e nuvens.'], ocean: ['Oceânico', 'Um oceano global com centenas de quilômetros de profundidade, sobre gelo comprimido.'],
  steam: ['Mundo de vapor', 'Mundo de água quente demais: o oceano se confunde com uma atmosfera espessa de vapor.'], snowball: ['Glacial', 'Congelado de polo a polo, talvez com um oceano escondido sob o gelo.'],
  titan: ['Tipo Titã', 'Frio extremo, névoa de hidrocarbonetos e lagos de metano.'], ice: ['Gelado', 'Crosta de gelo duro como rocha, coberta de crateras.'], cracked: ['Mundo de gelo rachado', 'As marés esticam o gelo, que racha e se renova. Pode haver um oceano embaixo.'],
  volcanic: ['Vulcânico', 'As marés amassam o interior e alimentam erupções sem parar.'], captured: ['Irregular', 'Pequeno demais para que a gravidade o deixasse redondo.'],
  ammonia: ['Gigante gasoso frio', 'Faixas de nuvens de amônia correm em sentidos opostos e giram tempestades que duram séculos.'], water: ['Gigante de nuvens de água', 'Nuvens de gelo de água cobrem quase tudo e refletem a maior parte da luz.'],
  clear: ['Gigante de céu limpo', 'Quente demais para nuvens de água: o hidrogênio limpo espalha a luz, e a cor vem do que existe em pequenas quantidades.'], alkali: ['Júpiter quente', 'Vapores de sódio e potássio absorvem quase toda a luz. É mais escuro que carvão.'],
  silicate: ['Júpiter ultraquente', 'Tão quente que nuvens de rocha e ferro brilham em brasa.'], icegiant: ['Gigante de gelo', 'Um manto de água, amônia e metano quentes sob hidrogênio e hélio. O metano absorve o vermelho da luz.'], neptunian: ['Netuno quente', 'Do tamanho de Netuno, mas perto da estrela. O gelo do interior virou um fluido quente e denso.'],
  subneptune: ['Mini-Netuno', 'O tipo mais comum na galáxia, e o Sistema Solar não tem nenhum: um núcleo sólido sob uma atmosfera profunda de hidrogênio e vapor.'], puffy: ['Gigante inchado', 'Tão pouco denso quanto algodão-doce, inflado pelo calor da estrela.'],
};
const PREFIX = { super: 'Super', mega: 'Mega', mini: 'Mini', micro: 'Micro' };
const size = (b) => (b.kind !== 'planet' || isGas(b.cls) ? '' : b.M > 10 ? 'mega' : b.M > 2 ? 'super' : b.M < 0.02 ? 'micro' : b.M < 0.2 ? 'mini' : '');
const HOTNESS = { ammonia: 'frio', water: 'de nuvens de água', clear: 'de céu limpo', alkali: 'quente', silicate: 'ultraquente' };
/** Como a classe completa "Lua" e "Superterra". */
const WITH = { molten: 'derretida', hadean: 'primordial', hycean: 'hiceânica', lava: 'de lava', mercurial: 'rochosa calcinada', selena: 'rochosa sem ar', iron: 'ferrosa', carbon: 'carbonácea', venus: 'em estufa', desert: 'desértica', mars: 'desértica fria', terra: 'com oceanos', ocean: 'oceânica', steam: 'em estufa de vapor', snowball: 'glacial', titan: 'tipo Titã', ice: 'gelada', cracked: 'de gelo rachado', volcanic: 'vulcânica', captured: 'irregular' };
const joined = (b) => (b.cls === 'terra' && b.sub ? b.sub.replace('Mundo ', '') : WITH[b.cls]);
/** Nome da classe, como "Superterra oceânica" ou "Lua de gelo rachado". */
export function classTitle(b) {
  if (b.kind === 'comet') return 'Núcleo de cometa'; const p = PREFIX[size(b)];
  const base = b.cls === 'terra' && b.sub ? b.sub : b.cls === 'neptunian' && b.T < 330 ? 'Netuno morno' : CLASSES[b.cls][0];
  if (b.kind === 'asteroid') return { coalrock: 'Asteroide carbonáceo', carbonrock: 'Asteroide carbonáceo', metalrock: 'Asteroide metálico', stonyrock: 'Asteroide rochoso', darkice: 'Asteroide de gelo e rocha' }[b.look] ?? 'Asteroide';
  if (b.kind === 'dwarf') return 'Planeta anão';
  if (b.kind === 'moon') return `Lua ${joined(b)}`;
  if (HOTNESS[b.cls] && b.M > 13 * JUP) return 'Anã marrom'; if (HOTNESS[b.cls]) return b.M > 2 * JUP ? `Super-Júpiter ${HOTNESS[b.cls]}` : b.M < 0.2 * JUP ? `Sub-Saturno ${HOTNESS[b.cls]}` : base;
  if (b.cls === 'icegiant' && b.M > 40) return 'Supernetuno gelado'; if (isGas(b.cls) || b.cls === 'molten') return base;
  if (!p) return base; if (p === 'Super' || p === 'Mega') return `${p}terra ${joined(b)}`;
  return `${base}, ${p === 'Mini' ? 'pequeno' : 'minúsculo'}`;
}
/** Clima em palavras. Sem ar para espalhar o calor, dia e noite são dois mundos. */
export function heatWord(b, zone) {
  const T = b.T; if (b.cls === 'molten') return 'incandescente, com o calor preso pelo vapor';
  const air = b.gas ?? isGas(b.cls); if (!air && !(b.P > 1e-3) && b.cls !== 'lava') { const day = subsolar(b); return day > 1050 ? 'incandescente de dia, gélido à noite' : day > 330 ? 'escaldante de dia, gélido à noite' : day > 250 ? 'frio de dia, gélido à noite' : T < 90 ? 'gélido' : 'muito frio'; }
  const w = T < 90 ? 'gélido' : T < 170 ? 'muito frio' : T < 262 ? 'frio' : T < 330 ? 'temperado' : T < 500 ? 'quente' : T < 1000 ? 'tórrido' : 'incandescente'; return w === 'temperado' && placeOf(b.light, zone, true) === 'hot' ? 'morno' : w;
}
/** Temperatura (K) do ponto onde a estrela está a pino, em um corpo sem ar. */
export const subsolar = (b) => mixT(394 * b.light ** 0.25 * (1 - Math.min(0.8, b.A ?? 0.1)) ** 0.25, 3); // o brilho medido de luas geladas passa de 100% (albedo geométrico), mas nenhuma reflete toda a luz

/** Classe de um planeta de gás pela temperatura de equilíbrio (escala de Sudarsky). */
export function gasClass(M, R, Teq) {
  const rho = 5.514 * M / R ** 3;
  if (M < 11 && R < 4.2) return 'subneptune'; if (rho < 0.25 && R > 5) return 'puffy';
  if (M < 60) return Teq < 215 ? 'icegiant' : 'neptunian';
  return Teq < 160 ? 'ammonia' : Teq < 260 ? 'water' : Teq < 850 ? 'clear' : Teq < 1450 ? 'alkali' : 'silicate';
}

const norm = (list) => { const s = list.reduce((t, x) => t + x[1], 0); return list.map(([n, x]) => [n, x / s]).filter((x) => x[1] > 5e-7).sort((a, b) => b[1] - a[1]); };
/** Atmosfera de um planeta de gás. */
export function gasAir(cls, Teq, rng) {
  const he = rng.range(0.08, 0.2), l = [['Hidrogênio molecular', 1 - he], ['Hélio', he]];
  if (cls === 'subneptune') l.push(['Vapor de água', rng.range(0.02, 0.35)], [Teq < 600 ? 'Metano' : 'Dióxido de carbono', rng.range(0.004, 0.05)]);
  else if (cls === 'neptunian') l.push(['Vapor de água', rng.range(0.005, 0.05)], [Teq < 700 ? 'Metano' : 'Monóxido de carbono', rng.range(0.003, 0.02)]);
  else if (cls === 'icegiant') l.push(['Metano', rng.range(0.01, 0.05)], ['Sulfeto de hidrogênio', rng.range(1e-6, 1e-5)]);
  else if (cls === 'ammonia') l.push(['Metano', rng.range(0.002, 0.007)], ['Amônia', rng.range(1e-4, 9e-4)]);
  else if (cls === 'water' || cls === 'clear') l.push(['Vapor de água', rng.range(0.001, 0.008)], ['Metano', rng.range(0.001, 0.004)]);
  else l.push(['Vapor de água', rng.range(3e-4, 2e-3)], ['Monóxido de carbono', rng.range(3e-4, 2e-3)], ['Sódio e potássio', rng.range(2e-6, 9e-6)]);
  if (cls === 'silicate') l.push(['Vapor de ferro e titânio', rng.range(1e-6, 3e-5)]);
  return norm(l);
}
/** Fração em massa do componente de densidade `x` que, misturado ao de densidade `y`, dá a densidade `rho`. */
const share = (rho, x, y) => (1 / y - 1 / rho) / (1 / y - 1 / x);
/**
 * Acerta a fração sorteada para fechar com a densidade do corpo. Mundos acima de 0,3 Terra se comprimem e ficam com o sorteio; os pequenos obedecem
 * à densidade; e os menores que ~200 km têm vãos por dentro, então só não podem ser mais densos do que aquilo de que são feitos.
 */
function balance(b, drawn, x, y, lo, hi) {
  const r = b.R0 ? b.R0 / EARTH_KM : b.r, rho = 5.514 * b.M / r ** 3, f = clamp(share(rho, x, y), lo, hi), k = clamp((Math.log(b.M) - Math.log(0.03)) / Math.log(10));
  return b.M < 3e-6 ? (x < y ? Math.min(drawn, f) : Math.max(lo, Math.min(drawn, Math.max(f, drawn * 0.35)))) : f + (drawn - f) * k;
}
/** Interior aproximado, em fração da massa. */
export function interior(b, rng) {
  if (isGas(b.cls)) {
    if (b.cls === 'subneptune') { const h = rng.range(0.01, 0.07), w = rng.range(0.05, 0.5); return norm([['Rocha e ferro', 1 - h - w], ['Água', w], ['Hidrogênio e hélio', h]]); }
    if (b.cls === 'icegiant' || b.cls === 'neptunian') { const h = rng.range(0.1, 0.25); return norm([['Água, amônia e metano', 0.62], ['Rocha e metais', 0.38 - h], ['Hidrogênio e hélio', h]]); }
    const z = clamp(0.12 * (b.M / JUP) ** -0.5, 0.02, 0.6); return norm([['Hidrogênio', 0.74 * (1 - z)], ['Hélio', 0.26 * (1 - z)], ['Rocha, gelo e metais', z]]);
  }
  const sic = b.bulk === 'carbonia', fe = b.bulk === 'ferria' || b.bulk === 'aquaria' || b.bulk === 'ice' ? rng.range(0.24, 0.38) : balance(b, rng.range(0.24, 0.38), 7.9, sic ? 2.73 : 3.3, 0.02, 0.6);
  if (b.bulk === 'ferria') { const f = balance(b, rng.range(0.55, 0.8), 7.9, 3.3, 0.3, 0.92); return norm([['Ferro e níquel', f], ['Silicatos', 1 - f]]); }
  if (b.bulk === 'carbonia') return norm([['Ferro e níquel', fe], ['Carbeto de silício', 0.6 - fe / 2], ['Grafite e diamante', 0.4 - fe / 2]]);
  if (b.bulk === 'aquaria') { const w = balance(b, rng.range(0.25, 0.5), 1, 3.6, 0.1, 0.8); return norm([['Água e gelo de alta pressão', w], ['Silicatos', (1 - w) * 0.7], ['Ferro e níquel', (1 - w) * 0.3]]); }
  if (b.bulk === 'ice') { const w = balance(b, rng.range(0.35, 0.7), 1, 3.3, 0.05, 0.95); return norm([['Gelo de água', w * 0.94], ['Gelos de metano e nitrogênio', w * 0.06], ['Rocha', 1 - w]]); }
  const r = b.R0 ? b.R0 / EARTH_KM : b.r, rho = 5.514 * b.M / r ** 3, w = b.M > 3e-6 && b.M < 0.01 && rho < 3.2 && b.light < 1 ? share(rho, 1, 3.3) : 0; // leve demais para ser só rocha, como Ceres: tem água presa no interior
  if (w) return norm([['Silicatos', (1 - w) * 0.98], ['Gelo e minerais com água', w], ['Ferro e níquel', (1 - w) * 0.02]]);
  return norm([['Silicatos', 1 - fe], ['Ferro e níquel', fe], ['Água', b.water ? 0.0004 * b.water : 1e-5]]);
}

/**
 * Decide a superfície e a atmosfera de um corpo sólido. Altera b: cls, P, air, T, water, A, life, bio (0 nada, 1 micróbios ou vida só no mar, 2 plantas em terra firme), deep (vida complexa no mar) e bio0.
 *
 * Garantias: sem ar, a temperatura sai só da luz, do reflexo e das marés · nenhum gás existe abaixo do ponto em que congelaria · acima de `MELT` a
 * superfície é de lava · mundo de água perto da estrela tem vapor ou perdeu a água · antes de `AGES.air` não há atmosfera, salvo o vapor primordial, e antes de `AGES.sea` não há mar · água líquida só dentro da zona habitável, de uma estrela
 * estável, com pressão e entre 0 e 55 °C · perto demais, quem tem ar passa de 60 °C · longe demais, ninguém passa de −28 °C · gelo só onde a luz é fraca.
 * @param b { M, r, bulk, light (luz recebida, Terra = 1), Teq0 (equilíbrio sem albedo), tidal (0..1) }
 * @param o { age, zone (de `habitable`), sunT (temperatura da estrela, para a vida), calm (falso se a estrela é gigante ou já morreu), P, water, real, lift }
 */
export function weather(b, rng, o = {}) {
  const age = o.age ?? 4.5, where = placeOf(b.light, o.zone, o.real), ratio = holdsAir(b.M, b.r, b.light), luck = rng(), draw = rng.gauss(), dice = rng(), eq = (A) => b.Teq0 * (1 - A) ** 0.25, heat = innerHeat(b.M, age);
  const set = (cls, A, T, P = 0, air = null) => { b.cls = cls; b.A = A; b.T = mixT(T, heat); b.P = P; b.air = air && norm(air); return b; };
  /** Mundo de água perto demais: o oceano inteiro virou atmosfera. */
  const vapor = (P) => { const T = Math.max(390, eq(0.5) * greenhouse(P, 0.6)), air = [['Vapor de água', 0.85], ['Dióxido de carbono', 0.1], ['Nitrogênio', 0.05]]; return set(T > MELT ? 'lava' : 'steam', 0.5, T, P, air); };
  /** Ar frio: o gás carbônico que passa do ponto de congelar vira neve, e com menos dele o mundo esfria mais. Só o que sobra aquece. */
  const chill = (cls, A, P, air) => {
    const i = air.findIndex((x) => x[0] === 'Dióxido de carbono'), share = air[i][1] / air.reduce((t, x) => t + x[1], 0), rest = P * (1 - share), at = (p) => mixT(eq(A) * greenhouse(rest + p > 0 ? (rest + p) * clamp(p / (rest + p) * 8) : 0), heat);
    let p = P * share; if (p > co2Frost(at(p))) { let lo = -30, hi = Math.log10(p); for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (10 ** m > co2Frost(at(10 ** m))) hi = m; else lo = m; } p = 10 ** lo; }
    const total = rest + p; return set(cls, A, eq(A) * greenhouse(total * clamp(p / total * 8)), total, air.map((x, k) => (k === i ? [x[0], p] : [x[0], rest * x[1] / (air.reduce((t, y) => t + y[1], 0) - air[i][1])])));
  };
  const icy = b.bulk === 'ice' || b.bulk === 'aquaria', wet = o.water ?? (b.bulk === 'aquaria' ? 1 : rng() < 0.72 ? clamp(0.6 + rng.gauss() * 0.26, 0, 0.97) : rng.range(0, 0.1)); b.water = 0; b.bio = b.bio0 = 0; b.deep = false; b.life = null; b.sub = null;
  if (b.tidal > 0.75 && b.M < 0.2 && eq(0.55) < MELT - 100) return set('volcanic', 0.55, eq(0.55) + 12, rng.range(1e-10, 3e-8), [['Dióxido de enxofre', 0.92], ['Monóxido de enxofre', 0.06], ['Enxofre', 0.02]]);
  const given = o.P != null, holds = given ? o.P > 1e-4 : age >= AGES.air && ratio < 1 && !(luck < 0.1 && b.M < 1.5 && !icy) && !(where === 'hot' && ratio > 0.55);

  // ---- Sem ar ----
  if (!holds) {
    const scorched = eq(0.1) > 1050, near = where === 'hot' || b.light > 1, r = makeRng(hash(b.seed ?? 1, 0x7e39)), u = !scorched && age < 0.03 && b.M > 0.02 && where !== 'cold' && !given ? r() : rng(); // `r`: sorteios à parte, para os outros mundos do sistema não mudarem
    if (b.bulk === 'aquaria' && near && !scorched && ratio < 1 && !(age < AGES.magma)) return vapor(10 ** r.range(1.6, 2.8)); // o oceano virou céu
    if (!given && !scorched && b.M > 0.02 && ratio < 1 && (near ? age < AGES.magma : where === 'mild' && age < AGES.crust)) return set('molten', 0.3, clamp(1950 - 5000 * age + 50 * draw, MELT + 50, 1950), 10 ** r.range(1.8, 2.6), [['Vapor de água', r.range(0.6, 0.85)], ['Dióxido de carbono', r.range(0.12, 0.3)], ['Hidrogênio molecular', r.range(0.01, 0.05)], ['Monóxido de carbono', r.range(0.01, 0.05)]]);
    if (b.bulk === 'aquaria' && near) { b.bulk = 'terra'; if (!o.real) b.r *= solidRadius(b.M, 'terra') / solidRadius(b.M, 'aquaria'); } // a gravidade não segurou o vapor: a água se foi, e ficou a rocha
    if (scorched) { const hot = 1.414 * eq(0.1), P = rockVapor(hot) * 10 ** (0.8 * u - 0.4), si = clamp((hot - 1800) / 1400); return set('lava', 0.1, eq(0.1), P, [['Vapor de sódio', 0.62 - 0.4 * si], ['Oxigênio', 0.24], ['Monóxido de silício', 0.1 + 0.42 * si], ['Vapor de ferro', 0.03]]); }
    if (icy && where === 'cold') { const A = 0.35 + 0.45 * u; return set(b.bulk === 'aquaria' || b.tidal > 0.3 ? 'cracked' : 'ice', A, eq(A)); }
    if (age < AGES.air && b.M > 0.03 && (b.bulk === 'terra' || icy) && !given) { const A = 0.07 + 0.07 * u; return set('hadean', A, eq(A)); }
    const A = 0.07 + 0.13 * u; return set(b.bulk === 'ferria' ? 'iron' : b.bulk === 'carbonia' ? 'carbon' : b.light > 1.6 ? 'mercurial' : 'selena', A, eq(A));
  }

  // ---- Com ar: a pressão nasce da massa, da idade e da sorte, e depois o clima a corrige ----
  const thin = ratio > 0.55 && !given, fresh = clamp(0.15 + (age - AGES.air) / 0.9, 0.15, 1); let P = given ? o.P : clamp(Math.exp(draw * 1.4) * b.M ** 0.8 * fresh * (thin ? 0.012 : 1), 2e-4, 60);
  const co2 = [['Dióxido de carbono', rng.range(0.75, 0.97)], ['Nitrogênio', rng.range(0.03, 0.2)], ['Argônio', rng.range(0.001, 0.03)]], n2 = [['Nitrogênio', rng.range(0.6, 0.85)], ['Dióxido de carbono', rng.range(0.1, 0.35)], ['Argônio', rng.range(0.003, 0.02)]];
  if (eq(0.3) > 1050) return set('lava', 0.12, eq(0.12), Math.min(P, 2), [['Monóxido de carbono', 0.5], ['Vapor de sódio', 0.2], ['Monóxido de silício', 0.18], ['Dióxido de carbono', 0.12]]);

  if (where === 'hot') { // sem chuva para lavar o dióxido de carbono, o ar engrossa e esquenta
    if (b.bulk === 'aquaria') { P = given ? P : clamp(P * 40 + 30, 30, 900); return vapor(P); }
    if (!given && dice < 0.6 || P > 4) { P = given ? P : clamp(P * 12 + 8, 8, 260); const A = rng.range(0.6, 0.78); const T = Math.max(430, eq(A) * greenhouse(P, 8)); return set(T > MELT ? 'lava' : 'venus', A, T, P, [...co2, ['Dióxido de enxofre', rng.range(1e-4, 5e-3)]]); }
    if (!given) P = Math.max(P, pressureFor(338 + 20 * dice, eq(0.25)) * 1.02); return set('desert', 0.25, eq(0.25) * greenhouse(P), P, co2);
  }
  if (where === 'cold') {
    if (b.Teq0 < 135) { const T = mixT(eq(0.22) * greenhouse(Math.min(P, 12), 0.35), heat); if (P > 0.05 && T > 62 && icy) return set('titan', 0.22, eq(0.22) * greenhouse(Math.min(P, 12), 0.35), Math.min(P, 12), [['Nitrogênio', 0.94], ['Metano', rng.range(0.01, 0.07)], ['Argônio', 0.005], ['Hidrogênio', 0.001]]);
      if (icy || T < 62) return set(icy ? 'ice' : 'selena', icy ? 0.7 : 0.15, eq(icy ? 0.7 : 0.15), 10 ** rng.range(-6.5, -4.2), [['Nitrogênio', 0.95], ['Metano', 0.04], ['Monóxido de carbono', 0.01]]); } // o próprio ar congela e cai como neve
    const frozen = icy || wet > 0.12, A = frozen ? 0.6 : 0.22; P = Math.min(P, pressureFor(240, eq(A))); if (!(P > 2e-4)) P = 2e-4; b.water = frozen ? (icy ? 1 : wet) : 0; return chill(frozen ? 'snowball' : 'mars', A, P, frozen ? n2 : co2);
  }

  // ---- Zona habitável ----
  const Z = o.zone?.S ?? { hot: 1.107, cold: 0.356 }, x = clamp((Math.log(b.light) - Math.log(Z.cold)) / (Math.log(Z.hot) - Math.log(Z.cold))), calm = o.calm !== false;
  if (wet > 0.12 && !thin && age >= AGES.sea && calm) {
    if (o.lift && eq(0.3) * greenhouse(P, 1.05) < 264) P = pressureFor(266, eq(0.3), 1.05); // mundo real com água na curadoria: gás carbônico bastante para não congelar
    let T; if (given) T = eq(0.3) * greenhouse(P, 1.05); else if (x < 0.4 && dice < 0.45) T = 0; // sem gás carbônico bastante, congelou
    else { T = clamp(262 + 34 * x ** 1.3 + draw * 7, 261, 318); P = clamp(pressureFor(T, eq(0.3), 1.05), 0.25, 30); T = eq(0.3) * greenhouse(P, 1.05); }
    if (T >= 258) {
      T = Math.min(T, 326); if (b.bulk === 'aquaria' && b.M > 2.2 && !given && dice > 0.62) { b.water = 1; b.bio = 0; b.life = 'Desconhecida: a pressão e o céu fechado escondem o oceano'; return set('hycean', 0.35, clamp(T + 14, 285, 326), rng.range(4, 60), [['Hidrogênio molecular', 0.86], ['Hélio', 0.1], ['Vapor de água', 0.02], ['Metano', 0.015], ['Dióxido de carbono', 0.006]]); }
      b.water = wet > 0.95 ? 1 : wet; const all = b.water === 1, seed = rng(), mild = T > 270 && T < 313 && P < 3, was = age >= AGES.plants && mild && seed < 0.42 || age >= AGES.microbes && seed < 0.68; // `was`: a regra antiga ainda decide quantos sorteios se gastam, para os outros mundos do sistema não mudarem
      b.bio0 = age >= AGES.plants && mild && seed < 0.1 + 0.55 * clamp((age - AGES.plants) / 5) ? (all ? 1 : 2) : age >= AGES.microbes && seed < 0.35 + 0.45 * clamp((age - AGES.microbes) / 3.5) ? 1 : 0; // a chance até a 0.25.0. `lookOf` ainda gasta os sorteios dela, para nenhum relevo mudar
      const odds = lifeOdds({ T, P, age, water: b.water, sunT: o.sunT }), grown = seed < odds.complex, life = Math.max(b.bio0, grown && !all ? 2 : seed < odds.microbes ? 1 : 0), ox = was ? rng() : makeRng(hash(b.seed ?? 1, 0x02))(), most = (0.21 + 0.14 * ox) / P; // `most`: acima de uns 0,35 bar de oxigênio, os incêndios o consomem
      b.bio = life; b.deep = all && grown; b.life = b.deep ? 'Complexa, só no oceano' : ['Nenhum sinal', 'Microbiana, só no oceano', 'Complexa, com vegetação em terra firme'][life]; const co = life === 2 && P < 3 ? rng.range(3e-4, 0.008) : clamp(0.02 + 0.13 * P, 0.02, 0.9) * rng.range(0.8, 1); // no ar espesso o gás carbônico sobra: há plantas, mas não dá para respirar
      b.sub = all ? null : b.water > 0.86 ? 'Mundo de arquipélagos' : b.water < 0.3 ? 'Mundo de mares rasos' : T < 271 ? 'Mundo de tundra' : life === 2 && T > 297 ? 'Mundo de selvas' : life === 2 ? 'Mundo de florestas' : null;
      return set(all ? 'ocean' : 'terra', 0.3, T, P, [['Nitrogênio', 0.99 - co - (life === 2 ? Math.min(0.2, most) : 0)], ['Dióxido de carbono', co], ['Oxigênio', life === 2 ? Math.min(0.14 + 0.12 * ox, most) : life ? 0.001 + 0.019 * ox : 1e-6], ['Argônio', rng.range(0.003, 0.02)], ['Vapor de água', rng.range(0.004, 0.02)]]);
    }
  }
  if ((wet > 0.12 || icy) && !thin && calm && (T0(eq, P) < 262 || b.light < 0.8)) { b.water = icy ? 1 : wet; P = Math.max(2e-3, Math.min(P, pressureFor(254, eq(0.6)))); return chill('snowball', 0.6, P, n2); }
  P = given ? P : Math.min(P, pressureFor(322, eq(0.25))); const T = Math.min(326, eq(0.25) * greenhouse(P)); return set(T < 262 ? 'mars' : 'desert', 0.25, T, P, co2);
}
const T0 = (eq, P) => eq(0.3) * greenhouse(P);
