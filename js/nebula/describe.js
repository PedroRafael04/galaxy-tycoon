// Ficha técnica de uma nebulosa, calculada só quando alguém olha para ela.
import { hash, makeRng } from '../core/rng.js';
import { EARTH, relative, len } from '../universe/position.js';
import { CON, TYPES, lookOf } from './catalog.js';

const ABOUT = {
  hii: 'Gás iluminado de dentro por estrelas massivas recém-nascidas, que arrancam os elétrons do hidrogênio e o fazem brilhar em vermelho.', refl: 'Poeira que não tem luz própria: espalha a luz das estrelas vizinhas, e o azul se espalha melhor que o vermelho.',
  dark: 'Poeira e gás tão densos e frios que bloqueiam tudo o que está atrás. É aqui que as próximas estrelas vão nascer.', wind: 'Gás varrido pelo vento de uma estrela massiva perto do fim da vida.',
  pn: 'As camadas externas de uma estrela como o Sol, sopradas no fim da vida e acesas pelo núcleo exposto. Não tem nada a ver com planetas: o nome vem da aparência ao telescópio.', snr: 'O que restou de uma estrela que explodiu. A onda de choque ainda varre e aquece o gás ao redor.',
  sn: 'Uma estrela explodindo agora. Por algumas semanas, brilha tanto quanto bilhões de sóis.',
};
const FATE = { hii: 'O vento e a luz das estrelas dispersam o gás em alguns milhões de anos e deixam um aglomerado aberto', refl: 'Vai se dispersar ou colapsar em novas estrelas', dark: 'Colapsar em novas estrelas', wind: 'Será atingida pela supernova da própria estrela', pn: 'Dissolver-se no espaço em cerca de 20 mil anos e deixar uma anã branca', snr: 'Misturar-se ao gás interestelar, enriquecendo-o com elementos pesados', sn: 'Virar um resto de supernova em algumas décadas' };
const EL = { cosmic: [['Hidrogênio', 0.71], ['Hélio', 0.27], ['Oxigênio', 0.0078], ['Carbono', 0.0034], ['Neônio', 0.0022], ['Ferro', 0.0019], ['Nitrogênio', 0.0011]], dust: [['Hidrogênio molecular', 0.70], ['Hélio', 0.28], ['Grãos de silicato e carbono', 0.0095], ['Monóxido de carbono', 0.006], ['Gelos de água e amônia', 0.0025]],
  pn: [['Hidrogênio', 0.66], ['Hélio', 0.325], ['Oxigênio', 0.006], ['Carbono', 0.005], ['Nitrogênio', 0.0025], ['Neônio', 0.0015]], wind: [['Hidrogênio', 0.45], ['Hélio', 0.53], ['Nitrogênio', 0.012], ['Oxigênio', 0.004], ['Ferro', 0.002]],
  ii: [['Hidrogênio', 0.44], ['Hélio', 0.38], ['Oxigênio', 0.11], ['Carbono', 0.02], ['Neônio', 0.02], ['Silício', 0.013], ['Ferro', 0.009]], ia: [['Ferro e níquel', 0.52], ['Silício', 0.18], ['Oxigênio', 0.12], ['Enxofre', 0.09], ['Cálcio', 0.03], ['Carbono', 0.02]] };
const LINES = { hii: 'H-alfa (656 nm), O III (501 nm), S II (672 nm)', refl: 'contínuo azul das estrelas', dark: 'nenhuma em luz visível; rádio do CO (2,6 mm)', wind: 'H-alfa (656 nm), O III (501 nm)', pn: 'O III (501 nm), H-alfa (656 nm), N II (658 nm)', snr: 'O III (501 nm), S II (672 nm), raios X', sn: 'contínuo térmico' };
const SPEC = { hii: ['O5', 'O6.5', 'O7', 'O8', 'O9.5', 'B0'], refl: ['B1', 'B2', 'B3', 'B8', 'A0'] };

const memo = new WeakMap();
export function describeNebula(n) {
  let d = memo.get(n); if (d) return d;
  const o = n.rec ?? {}, t = n.type, r = makeRng(hash(n.seed, 0xd0c5)), est = new Set(), get = (k, v) => { if (o[k] != null) return o[k]; if (n.real) est.add(k); return v; }, V = 4.19 * n.R ** 3 * 0.45, look = lookOf(n);
  const dens = { hii: 10 ** r.range(1, 3) * (12 / Math.max(3, n.R)) ** 0.7, refl: 10 ** r.range(2, 3), dark: 10 ** r.range(3, 5) * (3 / Math.max(1, n.R)) ** 0.8, wind: 10 ** r.range(1.5, 2.6), pn: Math.min(5e4, 250 / Math.max(0.12, n.R) ** 2.2), snr: 10 ** r.range(0, 2), sn: 1e9 }[t];
  const mass = get('mass', t === 'pn' ? r.range(0.15, 0.7) : t === 'sn' ? (/^I(a|pec)/.test(n.sn) ? 1.4 : r.range(3, 16)) : t === 'snr' ? Math.max(1.4, Math.min(3000, V * 8.7e-4 * 1.4)) : V * dens * 9.9e-4), age = n.age ?? get('age', { hii: 3e6, refl: 3e6, dark: 4e6, wind: 4e4, pn: 8000, snr: 1e4 }[t]);
  const v = get('v', t === 'pn' ? n.R / 1.35 / age / 3.336e-6 : t === 'snr' ? 0.45 * n.R / 1.15 / age / 3.336e-6 : t === 'sn' ? n.R / 1.4 / age / 3.336e-6 : t === 'wind' ? r.range(30, 90) : t === 'hii' ? r.range(9, 20) : 0);
  const Tg = o.Tg ?? { hii: r.range(7500, 10500), refl: r.range(25, 80), dark: o.T ?? r.range(8, 20), wind: r.range(8000, 14000), pn: r.range(9000, 16000), snr: age < 5000 ? 10 ** r.range(7, 7.8) : 10 ** r.range(6, 6.8), sn: /Ia/.test(n.sn) ? r.range(9500, 12500) : r.range(5500, 9000) }[t];
  const star = o.src ?? (t === 'hii' ? `${Math.max(1, look.stars.length)} estrelas massivas, a mais quente de tipo ${r.pick(SPEC.hii)}V` : t === 'refl' ? `estrela de tipo ${r.pick(SPEC.refl)}V` : t === 'pn' ? (n.real ? 'anã branca em formação' : 'anã branca recém-exposta') : t === 'wind' ? `estrela Wolf-Rayet ${r.pick(['WN5', 'WN6', 'WN8', 'WC7', 'WC8'])}` : t === 'snr' ? (n.sn === 'Ia' ? 'nenhum: a anã branca foi destruída' : look.mode === 2 ? 'pulsar no centro' : 'estrela de nêutrons ou buraco negro') : t === 'sn' ? (/^I(a|pec)/.test(n.sn) ? 'anã branca que passou do limite de massa' : n.sn?.startsWith('II') ? 'supergigante vermelha' : 'estrela massiva sem o hidrogênio externo') : null);
  d = { name: o.name ?? n.name, code: n.real ? o.alias.split(', ')[0] : n.code, alias: o.alias ?? '', kind: TYPES[t].kind, con: CON[o.con] ?? '', real: !!n.real, note: o.note ?? ABOUT[t], about: ABOUT[t], fate: FATE[t], diameter: o.dim ?? n.R * 2 / 1.25, measured: !!o.dim, mass, age, year: o.year, sn: n.sn, v, Tg, density: dens, star,
    starT: t === 'pn' ? get('T', r.range(35000, 160000)) : null, lines: LINES[t], mix: t === 'dark' || t === 'refl' ? EL.dust : t === 'pn' ? EL.pn : t === 'wind' ? EL.wind : t === 'sn' || t === 'snr' ? (/^I(a|pec)/.test(n.sn ?? '') ? EL.ia : EL.ii) : EL.cosmic, lum: n.lum, mag: n.lum ? 4.83 - 2.5 * Math.log10(n.lum) : null,
    fromEarth: len(relative(n.pos, EARTH)), fromCore: len(n.rel), est, form: !n.real ? null : look.shape ? 'medida em imagens do Digitized Sky Survey 2' : o.p || o.m ? 'modelo 3D com proporções e orientação da literatura' : t === 'sn' ? 'modelo do jogo no brilho máximo' : 'aproximada pelo modelo do jogo' };
  if (t !== 'pn' && t !== 'hii') est.delete('T'); memo.set(n, d); return d;
}
