// Ficha técnica de um planeta, lua ou asteroide, em três abas, e a aba "Sistema" das estrelas.
import { big, bigOf, dist, esc, num, sci } from '../core/format.js';
import { describeBody } from '../planet/describe.js';
import { classTitle, clamp } from '../planet/physics.js';
import { countOf, systemOf } from '../planet/system.js';
import { describeStar } from '../stellar/star.js';
import { cards } from './cards.js';

const row = (d, list) => `<dl>${list.filter(Boolean).map(([k, v, key]) => `<div><dt>${k}</dt><dd>${v}${key && d.est.has(key) ? '<small>estimado</small>' : ''}</dd></div>`).join('')}</dl>`;
const fit = (x) => (x >= 1e4 ? big(x) : x >= 100 ? num(x, 0) : x >= 10 ? num(x, 1) : x >= 0.1 ? num(x, 2) : x >= 1e-3 ? num(x, 4) : sci(x));
const len = (km) => (km >= 1e6 ? bigOf(km, 'km') : km >= 100 ? `${num(km, 0)} km` : km >= 1 ? `${num(km, 1)} km` : `${num(km * 1000, 0)} m`);
const span = (h) => (!isFinite(h) ? 'eterno' : h < 1 ? `${num(h * 60, 0)} minutos` : h < 72 ? `${num(h, 1)} horas` : h < 24 * 700 ? `${num(h / 24, h < 240 ? 2 : 1)} dias` : `${big(h / 8766)} anos`);
const orbitLen = (au) => (au >= 0.05 ? `${num(au, au < 1 ? 3 : 2)} UA` : bigOf(au * 1.495979e8, 'km'));
const temp = (T) => `${num(T, 0)} K (${num(T - 273.15, 0).replace('-', '−')} °C)`;
const pct = (x) => (x >= 0.9995 && x < 1 ? '99,9%' : x >= 0.01 ? `${num(x * 100, 1)}%` : x >= 1e-5 ? `${num(x * 100, x > 1e-4 ? 3 : 4)}%` : `${num(x * 1e6, x > 1e-6 ? 1 : 2)} ppm`);
const bar = (P) => (P >= 0.01 ? `${fit(P)} bar` : P >= 1e-6 ? `${num(P * 1e6, P < 1e-5 ? 1 : 0)} µbar` : sci(P, 'bar'));
const mix = (title, list) => `<h3>${title}</h3><ul>${list.map(([n, x]) => `<li><span>${n}</span><span>${pct(x)}</span><i style="width:${Math.max(0.4, 100 * Math.sqrt(x)).toFixed(1)}%"></i></li>`).join('')}</ul>`;
const plural = (n, one, many) => `${num(n, 0)} ${n === 1 ? one : many}`;

const after = (gyr) => (gyr < 9.5e-4 ? 'menos de 1 milhão' : `${num(gyr * 1000, gyr < 0.0095 ? 1 : 0)} ${gyr < 0.0015 ? 'milhão' : 'milhões'}`);
/** Régua da distância: onde o mundo está em relação à zona habitável da sua estrela, em escala logarítmica. */
function ruler(d) {
  if (d.dark) return '<p class="note"><b>Mundo sem sol.</b> Ele gira em torno de um buraco negro, que não dá luz nem calor. A foto usa uma luz artificial.</p>'; if (!d.place) return ''; const { hot2, hot, cold, cold2 } = d.zone.a, lo = Math.log(hot2 / 9), hi = Math.log(cold2 * 9), at = (a) => (100 * clamp((Math.log(a) - lo) / (hi - lo), 0.015, 0.985)).toFixed(1), n = (x) => num(x, x < 0.1 ? 3 : x < 10 ? 2 : 0);
  return `<div class="zone" role="img" aria-label="Distância da estrela: ${n(d.sunA)} UA. Zona habitável: de ${n(hot)} a ${n(cold)} UA."><i style="background:linear-gradient(90deg,#d8512a 0,#d99a3d ${at(hot2)}%,#4fae6b ${at(hot)}%,#4fae6b ${at(cold)}%,#5f9fc4 ${at(cold2)}%,#2c4f86 100%)"></i><b style="left:${at(d.sunA)}%"></b><small><span>quente</span><span>zona habitável: ${n(hot)} a ${n(cold)} UA</span><span>fria</span></small></div>`
    + (d.sunL < 0.12 && d.at !== 'hot' && d.sunA < 0.6 ? `<p class="note">A distância parece curta, mas esta estrela brilha ${d.sunL < 0.01 ? num(1 / d.sunL, 0) : num(1 / d.sunL, 1)} vezes menos que o Sol. O que conta é a luz que chega: ${fit(d.light)} × a da Terra.</p>` : d.sunL > 20 && d.at !== 'cold' ? `<p class="note">A distância parece longa, mas esta estrela brilha ${big(d.sunL)} vezes mais que o Sol. O que conta é a luz que chega: ${fit(d.light)} × a da Terra.</p>` : '');
}

export function bodyHead(b) { const d = describeBody(b); return { name: d.name, kind: d.title, code: `${b.parent ? `Lua de ${b.parent.name}, ` : ''}${d.system}${b.group && b.kind !== 'moon' ? `, ${b.group.toLowerCase().replace('terra', 'Terra').replace('júpiter', 'Júpiter').replace('kuiper', 'Kuiper')}` : ''}` }; }

export const BODY_TABS = {
  body(b) {
    const d = describeBody(b), small = d.km < 200;
    return `<p class="note">${esc(d.note ?? d.about)}</p>` + ruler(d) + row(d, [
      ['Classe', esc(d.title)], ['Clima', `${d.heat[0].toUpperCase()}${d.heat.slice(1)}`], d.alias && ['Nome oficial', esc(d.alias)], d.code && ['Designação', esc(d.code)], d.found && ['Descoberto em', String(d.found)], d.how && ['Como foi achado', d.how],
      ['Idade', `${bigOf(d.age * 1e9, 'anos')}<small>nasceu ${after(d.born)} de anos depois da estrela</small>`, 'age'], d.stage && ['Estágio', d.stage], ['Massa', d.M >= 0.01 ? `${fit(d.M)} × a da Terra` : sci(d.kg, 'kg'), 'M'], d.M > 20 && ['Em massas de Júpiter', num(d.M / 317.83, 2), 'M'], d.M >= 0.01 && ['Em quilogramas', sci(d.kg, 'kg'), 'M'],
      [small ? 'Raio médio' : 'Raio', `${len(d.km)}${d.r > 0.1 ? `<small>${fit(d.r)} × o da Terra${b.gas && d.r > 7 ? `, ${num(d.r / 10.97, 2)} × o de Júpiter` : ''}</small>` : ''}`, 'R'], d.shape && ['Dimensões', d.shape.map((x) => (x >= 1 ? num(x, x < 20 ? 1 : 0) : num(x, 2))).join(' × ') + ' km'], ['Diâmetro', len(d.km * 2), 'R'],
      ['Densidade média', `${num(d.density, 2)} g/cm³`, d.est.has('M') ? 'M' : 'R'], ['Gravidade', d.g >= 0.01 ? `${num(d.g, 2)} g<small>${num(d.gravity, 2)} m/s²</small>` : `${sci(d.gravity)} m/s²`, d.est.has('M') ? 'M' : 'R'], ['Velocidade de escape', d.escape >= 0.1 ? `${num(d.escape, 2)} km/s` : `${num(d.escape * 1000, 1)} m/s`],
      [b.gas ? 'Temperatura no topo das nuvens' : 'Temperatura média', temp(d.T), 'T'], d.own && ['De onde vem o calor', d.own], d.swing && ['Mínima e máxima', `${num(d.swing[0], 0)} a ${num(d.swing[1], 0)} K`], ['Reflete da luz (albedo)', pct(d.albedo ?? 0.1), 'A'],
      !b.gas && d.water > 0.02 && [b.cls === 'snowball' ? 'Coberto por gelo' : 'Coberto por água líquida', d.water >= 1 ? 'todo o globo' : pct(d.water)], d.life && ['Vida', `${d.life}${b.real && !b.id.includes('*sol/') ? '<small>suposição do jogo: ninguém mediu ainda</small>' : ''}`], d.place && ['Lugar no sistema', d.place], b.kind === 'planet' && !d.solo && ['Orbita', d.host === 'AB' ? 'as duas estrelas<small>planeta circumbinário</small>' : `só a estrela ${d.host}`], d.esi && ['Semelhança com a Terra', `${num(d.esi * 100, 0)}%`], d.geology && ['Atividade geológica', d.geology], d.field && ['Campo magnético', d.field], d.tone?.name && ['Cor', `${d.tone.name}<small>${esc(d.tone.why)}</small>`],
      b.kind !== 'moon' && ['Luas', d.moons ? num(d.moons, 0) : b.real && !b.id.includes('*sol') ? 'nenhuma conhecida' : 'nenhuma'], ['Anéis', d.rings ? `de ${len(d.rings.in * d.km)} a ${len(d.rings.out * d.km)} do centro${d.rings.made ? `<small>borda externa a ${num(d.rings.out, 1)} raios do planeta</small>` : ''}` : 'não'], d.rings?.made && ['Feitos de', d.rings.made], d.rings?.origin && ['Origem dos anéis', d.rings.origin],
    ]) + (b.moons.length ? `<h3 class="sub">Luas</h3>${cards(b.moons)}` : '') + (d.real ? `<p class="note">${b.id.includes('*sol') ? 'Fontes: JPL/NASA e literatura.' : 'Fontes: Open Exoplanet Catalogue e literatura. Só a órbita, a massa e o raio são medidos: a aparência e o clima são uma hipótese do jogo.'}</p>` : '');
  },
  air(b) {
    const d = describeBody(b), thin = !b.gas && d.P < 1e-4, scale = 8.314 * Math.max(20, d.T) / ((b.gas ? 2.3 : d.air?.[0]?.[0] === 'Dióxido de carbono' ? 43 : 29) * d.gravity);
    const head = b.gas ? '<p class="lead"><b>Atmosfera sem fundo</b></p><p class="note">Não há chão: o gás fica cada vez mais denso e quente até virar líquido.</p>' : !d.P || !d.air ? `<p class="lead"><b>Sem atmosfera</b></p><p class="note">${!b.real && d.age < 0.6 && b.kind !== 'asteroid' && b.M > 0.03 ? 'Este mundo é novo demais. O vento da estrela jovem e os impactos arrancam os gases, e o ar só se firma depois de uns 600 milhões de anos.' : 'A gravidade é fraca demais, ou a luz da estrela forte demais, para segurar um ar.'}</p>`
      : `<p class="lead"><b>${thin ? 'Exosfera, quase vácuo' : d.P < 0.05 ? 'Atmosfera rarefeita' : d.P < 3 ? 'Atmosfera moderada' : d.P < 30 ? 'Atmosfera densa' : 'Atmosfera esmagadora'}</b></p>`;
    const clouds = { terra: 'Água', ocean: 'Água', snowball: 'Cristais de gelo', hycean: 'Água, sob uma névoa de hidrocarbonetos', neptunian: 'Névoa alta e sais', venus: 'Ácido sulfúrico', steam: 'Vapor de água', mars: 'Gelo e poeira, poucas', desert: 'Poeira', titan: 'Metano, sob névoa de hidrocarbonetos', ammonia: 'Amônia e hidrossulfeto de amônio', water: 'Gelo de água', clear: 'Nenhuma visível', alkali: 'Nenhuma: o sódio e o potássio absorvem a luz', silicate: 'Silicatos, ferro e coríndon', icegiant: 'Metano', subneptune: 'Névoa alta', puffy: 'Névoa alta' }[b.cls];
    return head + row(d, [!b.gas && d.P > 0 && ['Pressão na superfície', bar(d.P), 'P'], !b.gas && d.P > 1e-4 && ['Em relação à Terra', `${fit(d.P / 1.013)} ×`, 'P'], (b.gas || d.P > 1e-4) && ['Altura de escala', `${num(scale, 1)} km`], (b.gas || d.P > 1e-3) && clouds && ['Nuvens', clouds], !b.gas && d.P > 0.01 && ['O céu visto do chão', { terra: d.sky, ocean: d.sky, snowball: d.sky, hycean: 'claro e sem forma, sempre encoberto', venus: 'alaranjado e opaco', steam: 'branco leitoso', mars: 'cor de poeira, azul ao pôr do sol', desert: 'amarelado de poeira', titan: 'laranja-escuro', lava: 'vermelho-escuro' }[b.cls] ?? 'quase negro'], !b.gas && d.P > 0.01 && ['Dá para respirar?', d.air?.some(([n, x]) => n === 'Oxigênio' && x * d.P > 0.13 && x * d.P < 0.5) && !d.air.some(([n, x]) => n === 'Dióxido de carbono' && x * d.P > 0.03) && d.P < 5 ? 'Sim' : 'Não']])
      + (d.air ? `<div class="mix">${mix('Gases, em volume', d.air)}</div>` : '') + (d.core.length ? `<div class="mix">${mix('Interior, em massa', d.core)}</div>` : '') + `<p class="note">${b.real ? (b.id.includes('*sol') ? 'O interior é uma estimativa dos modelos atuais.' : 'Atmosfera e interior calculados pelo modelo do jogo, salvo quando a nota do planeta diz o contrário.') : 'Composição calculada pelo modelo do jogo a partir da massa, da temperatura e do lugar em que o corpo nasceu.'}</p>`;
  },
  orbit(b) {
    const d = describeBody(b), who = b.parent ? b.parent.name : d.sunName;
    return row(d, [
      [b.parent ? `Distância de ${esc(who)}` : d.host === 'AB' ? 'Distância do baricentro' : d.dark ? 'Distância do buraco negro' : 'Distância da estrela', orbitLen(d.a)], d.e > 0.004 && ['Mais perto e mais longe', `${orbitLen(d.peri)} e ${orbitLen(d.apo)}`], b.parent && ['Distância da estrela', orbitLen(d.sunA)], ['Período orbital', span(d.year * 24)], ['Velocidade na órbita', `${num(d.speed, d.speed < 1 ? 3 : 1)} km/s`], ['Excentricidade', num(d.e, 4)], ['Inclinação da órbita', `${num(d.inc, 1)}°${d.inc > 90 ? '<small>anda ao contrário</small>' : ''}`],
      ['Período de rotação', `${span(d.day)}${d.locked ? '<small>travada por maré</small>' : ''}`, 'rot'], !d.locked && ['Duração do dia', span(d.solar), 'rot'], ['Inclinação do eixo', `${num(d.tilt, 1)}°${d.retro ? '<small>gira ao contrário</small>' : ''}`, 'rot'], d.flat > 0.001 && ['Achatamento nos polos', pct(d.flat)],
      ['Luz que recebe', d.light < 1e-9 ? 'nenhuma' : `${fit(d.light)} × a da Terra`], !d.dark && ['Tamanho da estrela no céu', d.sunSize > 0.1 ? `${num(d.sunSize, 2)}°<small>${num(d.sunSize / 0.533, 1)} × o Sol visto da Terra</small>` : `${num(d.sunSize * 3600, 0)}″`], [d.host === 'AB' ? 'Estrelas' : d.dark ? 'Buraco negro' : 'Estrela', esc(d.sunName)], ['Distância até a Terra', b.id.endsWith('*sol/terra') ? 'é aqui' : dist(d.fromEarth)], ['Distância até você', '<span data-live="far"></span>'],
    ]) + (d.locked ? `<p class="note">${b.parent ? `Mostra sempre a mesma face para ${esc(who)}.` : 'Um lado vive em dia eterno e o outro, em noite eterna.'}</p>` : '') + '<p class="note">As órbitas ficam paradas na posição de hoje. A rotação aparece 60 vezes mais rápida que a real.</p>';
  },
};

/** "8 planetas, 88 luas e 2 cinturões" */
export function systemCount(sys) {
  const c = countOf(sys), l = [sys.pair && ({ 0: '2 estrelas', 1: '1 buraco negro e 1 estrela', 2: '2 buracos negros' })[[sys.pair.a, sys.pair.b].filter((s) => s.s.kind === 'bh').length], c.planet && plural(c.planet, 'planeta', 'planetas'), c.moon && plural(c.moon, 'lua', 'luas'), c.dwarf + c.asteroid + c.comet && plural(c.dwarf + c.asteroid + c.comet, 'corpo menor', 'corpos menores'), sys.belts.length && plural(sys.belts.length, 'cinturão', 'cinturões')].filter(Boolean);
  if (l[0]?.startsWith('1 buraco negro e') && l.length > 1) l[0] = '1 buraco negro, 1 estrela'; return l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] ?? '';
}
const KINDS = [['planet', 'Planetas'], ['dwarf', 'Planetas anões'], ['asteroid', 'Asteroides'], ['comet', 'Cometas']];
const shelf = (bodies, of = '') => KINDS.map(([k, t]) => { const l = bodies.filter((b) => b.kind === k).sort((a, b) => a.orbit.a - b.orbit.a); return l.length ? `<h3 class="sub">${t}${of}</h3>${cards(l)}` : ''; }).join('');
export function systemTab(s) {
  const sys = systemOf(s), p = sys.pair, hole = s.s.kind === 'bh';
  if (!p && !sys.bodies.length) return `<p class="lead"><b>${s.real ? 'Nenhum planeta conhecido' : 'Sem planetas'}</b></p><p class="note">${hole ? 'É o mais comum: a explosão que cria um buraco negro costuma destruir ou expulsar os planetas.' : s.real ? 'Até hoje nenhum planeta foi confirmado aqui. Como esta estrela é real, o jogo não inventa mundos para ela.' : 'Nem toda estrela tem companhia: algumas nunca formaram planetas, e outras os expulsaram ou engoliram.'}</p>`;
  const head = `<p class="lead"><b>${esc(sys.name)}</b></p><p class="note">${systemCount(sys)}. ${sys.real ? (s.id.endsWith('*sol') ? 'Só estão aqui as luas e os corpos menores mais conhecidos.' : sys.bodies.length ? 'Planetas já descobertos pela astronomia.' : 'Nenhum planeta foi confirmado aqui até hoje.') : `Órbitas até ${num(sys.span, sys.span < 1 ? 2 : 0)} UA.`}</p>`;
  if (!p) return head + (hole ? '<p class="note">Sem estrela, não há dia nem calor: estes mundos só têm o que resta do próprio interior.</p>' : '') + shelf(sys.bodies);
  const [A, B] = [p.a, p.b].map((x) => describeStar(x).name), of = { '': ` em volta de ${esc(A)}`, B: ` em volta de ${esc(B)}`, AB: ' em volta das duas, no baricentro' };
  return head + `<h3 class="sub">O par</h3>${cards([p.a, p.b])}` + sys.hosts.map((h) => shelf(sys.bodies.filter((b) => b.h === h), of[h.key])).join('');
}
