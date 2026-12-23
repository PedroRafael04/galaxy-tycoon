// Física simplificada dos corpos de um sistema: tamanho, temperatura, atmosfera e classe.
// As classes seguem a ideia do Space Engine: composição (ferro, carbono, rocha, água, gás) + tamanho + temperatura + líquido.
export const AU_LY = 1 / 63241.1, KM_LY = 1 / 9.4607e12, EARTH_KM = 6371, EARTH_KG = 5.972e24, JUP = 317.83;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Temperatura de equilíbrio (K) a `a` UA de uma estrela de luminosidade L, com albedo A. */
export const equilibrium = (L, a, A = 0.3) => 278.5 * L ** 0.25 / Math.sqrt(a) * (1 - A) ** 0.25;
/** Raio (Terras) de um corpo sólido, conforme do que ele é feito. */
export const solidRadius = (M, bulk) => ({ ferria: 0.8, carbonia: 1.06, terra: 1, aquaria: 1.24, ice: 1.33 }[bulk] ?? 1) * (M < 0.01 ? 0.96 * M ** 0.305 : M ** 0.274);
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
export const greenhouse = (P, k = 1) => (1 + 0.75 * k * 0.84 * P ** 0.62) ** 0.25;
/** Achatamento causado pela rotação (horas), dada a densidade em g/cm³. */
export const flattening = (hours, density) => Math.min(0.2, 8.717 / (hours * hours * density));

const GAS = new Set(['ammonia', 'water', 'clear', 'alkali', 'silicate', 'icegiant', 'subneptune', 'puffy']);
export const isGas = (cls) => GAS.has(cls);
export const CLASSES = {
  lava: ['Mundo de lava', 'A superfície derrete sob o calor da estrela, e a rocha chega a evaporar.'], mercurial: ['Rochoso calcinado', 'Sem ar para protegê-lo, torra de dia e congela à noite.'],
  selena: ['Rochoso sem ar', 'Superfície antiga, marcada por bilhões de anos de impactos.'], iron: ['Ferroso', 'Quase só o núcleo metálico, como se um choque gigante tivesse arrancado o manto.'],
  carbon: ['Carbonáceo', 'Mais carbono que oxigênio: crosta de grafite e carbetos, talvez com diamante no interior.'], venus: ['Estufa', 'O dióxido de carbono prendeu o calor até a superfície virar um forno, sob nuvens que nunca se abrem.'],
  desert: ['Desértico', 'Tem ar, mas quase nenhuma água: dunas, cânions e tempestades de poeira.'], mars: ['Desértico frio', 'Ar rarefeito demais para água líquida. O que havia de água virou gelo.'],
  terra: ['Tipo Terra', 'Continentes, oceanos de água líquida e nuvens.'], ocean: ['Oceânico', 'Um oceano global com centenas de quilômetros de profundidade, sobre gelo comprimido.'],
  steam: ['Estufa de vapor', 'Mundo de água quente demais: o oceano se confunde com uma atmosfera espessa de vapor.'], snowball: ['Glacial', 'Congelado de polo a polo, talvez com um oceano escondido sob o gelo.'],
  titan: ['Tipo Titã', 'Frio extremo, névoa de hidrocarbonetos e lagos de metano.'], ice: ['Gelado', 'Crosta de gelo duro como rocha, coberta de crateras.'], cracked: ['Crosta de gelo rachada', 'As marés esticam o gelo, que racha e se renova. Pode haver um oceano embaixo.'],
  volcanic: ['Vulcânico', 'As marés amassam o interior e alimentam erupções sem parar.'], captured: ['Irregular', 'Pequeno demais para que a gravidade o deixasse redondo.'],
  ammonia: ['Gigante gasoso frio', 'Faixas de nuvens de amônia correm em sentidos opostos e giram tempestades que duram séculos.'], water: ['Gigante gasoso temperado', 'Nuvens brancas de água cobrem quase tudo e refletem a maior parte da luz.'],
  clear: ['Gigante gasoso morno', 'Quente demais para nuvens: o hidrogênio limpo espalha a luz e deixa o planeta azul.'], alkali: ['Júpiter quente', 'Vapores de sódio e potássio absorvem quase toda a luz. É mais escuro que carvão.'],
  silicate: ['Júpiter ultraquente', 'Tão perto da estrela que nuvens de rocha e ferro brilham em brasa.'], icegiant: ['Gigante de gelo', 'Um manto de água, amônia e metano quentes sob hidrogênio e hélio. O metano o deixa azul.'],
  subneptune: ['Mini-Netuno', 'O tipo mais comum na galáxia, e o Sistema Solar não tem nenhum: um núcleo sólido sob uma atmosfera profunda de hidrogênio e vapor.'], puffy: ['Gigante inchado', 'Tão pouco denso quanto algodão-doce, inflado pelo calor da estrela.'],
};
const size = (b) => {
  if (b.kind === 'moon' || b.kind === 'dwarf' || b.kind === 'asteroid' || b.kind === 'comet') return '';
  if (b.cls === 'subneptune' || b.cls === 'icegiant') return b.M > 62 ? 'super' : '';
  if (isGas(b.cls)) return b.M > 2 * JUP ? 'super' : b.M < 0.2 * JUP ? 'sub' : '';
  return b.M > 10 ? 'mega' : b.M > 2 ? 'super' : b.M < 0.02 ? 'micro' : b.M < 0.2 ? 'mini' : '';
};
const PREFIX = { super: 'Super', mega: 'Mega', sub: 'Sub', mini: 'Mini', micro: 'Micro' };
const heat = (T) => (T < 90 ? 'gélido' : T < 170 ? 'muito frio' : T < 250 ? 'frio' : T < 330 ? 'temperado' : T < 500 ? 'quente' : T < 1000 ? 'tórrido' : 'incandescente');
/** Nome da classe, como "Superterra oceânica" ou "Lua de gelo rachado". */
export function classTitle(b) {
  if (b.kind === 'comet') return 'Núcleo de cometa'; const base = CLASSES[b.cls][0];
  if (b.kind === 'asteroid') return { coalrock: 'Asteroide carbonáceo', carbonrock: 'Asteroide carbonáceo', metalrock: 'Asteroide metálico', stonyrock: 'Asteroide rochoso', darkice: 'Asteroide de gelo e rocha' }[b.look] ?? 'Asteroide';
  if (b.kind === 'dwarf') return 'Planeta anão'; const p = PREFIX[size(b)];
  if (b.kind === 'moon') return b.cls === 'captured' ? 'Lua irregular' : `Lua, ${base[0].toLowerCase()}${base.slice(1)}`;
  if (b.cls === 'terra' && p) return p === 'Super' ? 'Superterra com oceanos' : `${p}terra com oceanos`;
  if (!isGas(b.cls) && p === 'Super') return `Superterra, ${base[0].toLowerCase()}${base.slice(1)}`;
  if (isGas(b.cls) && b.cls !== 'subneptune' && p) return `${base}, ${p === 'Super' ? 'supermassivo' : 'leve'}`;
  return p && !isGas(b.cls) ? `${base}, ${p === 'Mega' ? 'gigante' : p === 'Mini' ? 'pequeno' : 'minúsculo'}` : base;
}
export const heatWord = heat;

/** Classe de um planeta de gás pela temperatura de equilíbrio (escala de Sudarsky). */
export function gasClass(M, R, Teq) {
  const rho = 5.514 * M / R ** 3;
  if (M < 11 && R < 4.2) return 'subneptune'; if (rho < 0.18 && R > 5) return 'puffy';
  if (M < 60 && Teq < 700) return 'icegiant';
  return Teq < 160 ? 'ammonia' : Teq < 260 ? 'water' : Teq < 850 ? 'clear' : Teq < 1450 ? 'alkali' : 'silicate';
}

const norm = (list) => { const s = list.reduce((t, x) => t + x[1], 0); return list.map(([n, x]) => [n, x / s]).filter((x) => x[1] > 5e-7).sort((a, b) => b[1] - a[1]); };
/** Atmosfera de um planeta de gás. */
export function gasAir(cls, Teq, rng) {
  const he = rng.range(0.08, 0.2), l = [['Hidrogênio molecular', 1 - he], ['Hélio', he]];
  if (cls === 'subneptune') l.push(['Vapor de água', rng.range(0.02, 0.35)], [Teq < 600 ? 'Metano' : 'Dióxido de carbono', rng.range(0.004, 0.05)]);
  else if (cls === 'icegiant') l.push(['Metano', rng.range(0.01, 0.05)], ['Sulfeto de hidrogênio', rng.range(1e-6, 1e-5)]);
  else if (cls === 'ammonia') l.push(['Metano', rng.range(0.002, 0.007)], ['Amônia', rng.range(1e-4, 9e-4)]);
  else if (cls === 'water' || cls === 'clear') l.push(['Vapor de água', rng.range(0.001, 0.008)], ['Metano', rng.range(0.001, 0.004)]);
  else l.push(['Vapor de água', rng.range(3e-4, 2e-3)], ['Monóxido de carbono', rng.range(3e-4, 2e-3)], ['Sódio e potássio', rng.range(2e-6, 9e-6)]);
  if (cls === 'silicate') l.push(['Vapor de ferro e titânio', rng.range(1e-6, 3e-5)]);
  return norm(l);
}
/** Interior aproximado, em fração da massa. */
export function interior(b, rng) {
  if (isGas(b.cls)) {
    if (b.cls === 'subneptune') { const h = rng.range(0.01, 0.07), w = rng.range(0.05, 0.5); return norm([['Rocha e ferro', 1 - h - w], ['Água', w], ['Hidrogênio e hélio', h]]); }
    if (b.cls === 'icegiant') { const h = rng.range(0.1, 0.25); return norm([['Água, amônia e metano', 0.62], ['Rocha e metais', 0.38 - h], ['Hidrogênio e hélio', h]]); }
    const z = clamp(0.12 * (b.M / JUP) ** -0.5, 0.02, 0.6); return norm([['Hidrogênio', 0.74 * (1 - z)], ['Hélio', 0.26 * (1 - z)], ['Rocha, gelo e metais', z]]);
  }
  const fe = rng.range(0.24, 0.38);
  if (b.bulk === 'ferria') { const f = rng.range(0.55, 0.8); return norm([['Ferro e níquel', f], ['Silicatos', 1 - f]]); }
  if (b.bulk === 'carbonia') return norm([['Ferro e níquel', fe], ['Carbeto de silício', 0.6 - fe / 2], ['Grafite e diamante', 0.4 - fe / 2]]);
  if (b.bulk === 'aquaria') { const w = rng.range(0.25, 0.5); return norm([['Água e gelo de alta pressão', w], ['Silicatos', (1 - w) * 0.7], ['Ferro e níquel', (1 - w) * 0.3]]); }
  if (b.bulk === 'ice') { const w = rng.range(0.35, 0.7); return norm([['Gelo de água', w * 0.94], ['Gelos de metano e nitrogênio', w * 0.06], ['Rocha', 1 - w]]); }
  return norm([['Silicatos', 1 - fe], ['Ferro e níquel', fe], ['Água', b.water ? 0.0004 * b.water : 1e-5]]);
}

/**
 * Decide a superfície e a atmosfera de um corpo sólido. Altera b: cls, P, air, T, water, A.
 * @param b { M, r, bulk, light (luz recebida, Terra = 1), Teq0 (equilíbrio sem albedo), tidal (0..1), cold }
 */
export function weather(b, rng, opts = {}) {
  const ratio = holdsAir(b.M, b.r, b.light), luck = rng(), g = b.M / b.r ** 2, eq = (A) => b.Teq0 * (1 - A) ** 0.25;
  const wet = opts.water ?? (b.bulk === 'aquaria' ? 1 : b.Teq0 < 380 && rng() < 0.72 ? clamp(0.62 + rng.gauss() * 0.24, 0, 0.97) : rng() < 0.3 ? rng.range(0, 0.1) : 0);
  let P = ratio < 1 ? Math.exp(rng.gauss() * 1.7) * b.M ** 0.8 * (b.light > 1.6 ? 25 : 1) : 0;
  if (ratio > 0.55 && ratio < 1) P *= 0.02 * rng(); if (luck < 0.1 && b.M < 1.5) P = 0; if (opts.P != null) P = opts.P; if (P < 1e-4) P = 0;
  b.water = 0; b.P = P; b.air = null;
  if (b.tidal > 0.75 && b.M < 0.2) { b.A = 0.55; b.T = eq(b.A) + 12; b.cls = 'volcanic'; b.P = rng.range(1e-10, 3e-8); b.air = norm([['Dióxido de enxofre', 0.92], ['Monóxido de enxofre', 0.06], ['Enxofre', 0.02]]); return b; }
  if (!P) {
    b.A = b.bulk === 'ice' ? rng.range(0.35, 0.8) : rng.range(0.07, 0.2); b.T = eq(b.A);
    b.cls = b.T > 1050 ? 'lava' : b.bulk === 'ice' ? (b.tidal > 0.3 ? 'cracked' : 'ice') : b.bulk === 'aquaria' && b.T < 260 ? 'cracked' : b.bulk === 'ferria' ? 'iron' : b.bulk === 'carbonia' ? 'carbon' : b.T > 420 ? 'mercurial' : 'selena';
    if (b.cls === 'lava') { b.P = 10 ** rng.range(-5, -1.5); b.air = norm([['Vapor de sódio', 0.6], ['Oxigênio', 0.25], ['Monóxido de silício', 0.15]]); }
    return b;
  }
  const co2 = [['Dióxido de carbono', rng.range(0.75, 0.97)], ['Nitrogênio', rng.range(0.03, 0.2)], ['Argônio', rng.range(0.001, 0.03)]];
  let T = eq(0.3) * greenhouse(P, 1.05);
  if (eq(0.3) > 1050) { b.cls = 'lava'; b.A = 0.12; b.T = eq(0.12); b.P = Math.min(P, 2); b.air = norm([['Monóxido de carbono', 0.5], ['Vapor de sódio', 0.2], ['Monóxido de silício', 0.18], ['Dióxido de carbono', 0.12]]); return b; }
  if (b.bulk === 'aquaria' && eq(0.3) > 320) { b.cls = 'steam'; b.A = 0.5; b.P = P * 40 + 30; b.T = eq(0.5) * greenhouse(b.P, 0.6); b.water = 1; b.air = norm([['Vapor de água', 0.85], ['Dióxido de carbono', 0.1], ['Nitrogênio', 0.05]]); return b; }
  if (b.light > 1.45 && P > 4 || T > 420 && P > 3) { b.cls = 'venus'; b.P = P * 3 + 12; b.A = rng.range(0.6, 0.78); b.T = eq(b.A) * greenhouse(b.P, 3.6); b.air = norm([...co2, ['Dióxido de enxofre', rng.range(1e-4, 5e-3)]]); return b; }
  if (b.Teq0 < 130) { b.cls = P > 0.05 ? 'titan' : 'ice'; b.A = P > 0.05 ? 0.22 : 0.7; b.T = eq(b.A) * greenhouse(P, 0.35); b.air = norm([['Nitrogênio', 0.94], ['Metano', rng.range(0.01, 0.07)], ['Argônio', 0.005], ['Hidrogênio', 0.001]]); return b; }
  if (P < 0.04) { b.A = 0.22; b.T = eq(0.22) * greenhouse(P); b.cls = b.T < 285 ? 'mars' : 'desert'; b.air = norm(co2); return b; }
  if (b.Teq0 > 225 && T < 252 && rng() < 0.75) { P = b.P = Math.max(P, 0.5) * rng.range(1.5, 4); T = eq(0.3) * greenhouse(P, 1.5); } // o ciclo do carbono engrossa o ar dos mundos mornos
  b.A = 0.3; b.T = T;
  if (wet > 0.12 && T > 252 && T < 345) {
    b.water = wet > 0.95 ? 1 : wet; b.cls = b.water === 1 ? 'ocean' : 'terra';
    const old = opts.age ?? 4, seed = rng(), life = old > 0.7 && T < 330 ? (seed < 0.36 ? 2 : seed < 0.62 ? 1 : 0) : 0; b.life = ['Nenhum sinal', 'Microbiana, só no oceano', 'Complexa, com vegetação em terra firme'][b.cls === 'ocean' ? Math.min(1, life) : life]; b.bio = b.cls === 'ocean' ? Math.min(1, life) : life;
    b.air = norm([['Nitrogênio', rng.range(0.6, 0.85)], ['Dióxido de carbono', life === 2 ? rng.range(3e-4, 0.01) : rng.range(0.02, 0.3)], ['Oxigênio', life === 2 ? rng.range(0.12, 0.28) : life ? rng.range(0.001, 0.03) : 1e-6], ['Argônio', rng.range(0.003, 0.02)], ['Vapor de água', rng.range(0.004, 0.02)]]); return b;
  }
  if (wet > 0.12 && T <= 252) { b.cls = 'snowball'; b.A = 0.6; b.T = eq(0.6) * greenhouse(P); b.water = wet; b.air = norm([['Nitrogênio', 0.88], ['Dióxido de carbono', 0.08], ['Argônio', 0.02]]); return b; }
  b.cls = b.T < 225 ? 'mars' : 'desert'; b.air = norm(co2); return b;
}
