// Regras que nenhum mundo sorteado pode quebrar. Usado pelos testes e pelas auditorias.
import { describeBody } from '../js/planet/describe.js';
import { lookOf } from '../js/planet/looks.js';
import { AGES, co2Frost, habitable, holdsAir, innerHeat, isGas, MELT, placeOf, rockVapor } from '../js/planet/physics.js';

/** @returns {string[]} contradições encontradas na ficha do corpo `b` (vazia se tudo fecha) */
export function contradictions(b, loose = !!b.real) {
  const e = [], d = describeBody(b), gas = isGas(b.cls), age = b.age, star = b.star, at = placeOf(b.light, habitable(b.sun), loose), sea = ['terra', 'ocean', 'hycean'].includes(b.cls), say = (bad, text) => bad && e.push(text), S = b.light;
  say(!(age > 0), 'idade inválida'); say(age >= star.age, 'mais velho que a estrela'); say(b.parent && b.cls !== 'captured' && age > b.parent.age, 'lua mais velha que o planeta');
  if (!gas) {
    say(age < AGES.air && b.P > 1e-7 && !['lava', 'molten', 'steam'].includes(b.cls), 'novo demais para ter ar'); say(age < AGES.sea && sea, 'novo demais para ter mar'); say(age < AGES.microbes && b.bio > 0, 'novo demais para ter vida'); say(age < AGES.plants && b.bio === 2, 'novo demais para ter florestas');
    say(sea && at !== 'mild', 'mar fora da zona habitável'); say(sea && (b.T < 255 || b.T > 330), 'mar congelado ou fervendo'); say(sea && b.P < 0.1, 'mar sem pressão'); say(sea && b.sun.kind !== 'ms' && b.sun.kind !== 'sub', 'mar em volta de estrela gigante ou morta'); say(sea !== (b.water > 0 && b.cls !== 'snowball'), 'água na ficha e classe não combinam');
    say(at === 'hot' && b.P > 1e-3 && b.T < 330, 'perto da estrela, com ar e ameno'); say(at === 'cold' && b.T > 262, 'longe da estrela e sem frio'); say(['ice', 'cracked', 'titan'].includes(b.cls) && S > 0.45, 'gelo perto da estrela'); say(b.cls === 'snowball' && (at === 'hot' || b.T > 262), 'glacial sem frio');
    say(['lava', 'mercurial', 'venus', 'steam', 'molten'].includes(b.cls) && at === 'cold', 'classe quente longe da estrela'); say(b.cls === 'molten' && age > AGES.magma, 'derretido depois de velho'); say(b.cls === 'hadean' && age > AGES.air, 'primordial depois de velho');
    say(b.T < 278.5 * S ** 0.25 * 0.6, 'mais frio do que a luz permite'); // Balanço de energia, refeito aqui por fora do gerador: luz absorvida = calor emitido
    const lit = 278.5 * S ** 0.25 * (1 - (b.A ?? 0.3)) ** 0.25, inner = innerHeat(b.M, age), bare = (lit ** 4 + inner ** 4 + 60) ** 0.25, look = b.look ? null : lookOf(b), co2 = b.air?.find((x) => x[0] === 'Dióxido de carbono')?.[1] ?? 0;
    if (!b.look) {
      say(!(b.P > 0.01) && b.tidal < 0.3 && Math.abs(b.T - bare) > bare * 0.05 + 2 && !b.real, `sem ar, devia ter ${Math.round(bare)} K e tem ${Math.round(b.T)}`); say(b.P > 0.01 && b.T < lit * 0.97, 'com ar, mais frio que o equilíbrio'); say(b.P > 1e-3 && b.cls !== 'molten' && b.T > lit * 4.2, 'estufa forte demais');
      say(b.P > 1e-3 && co2 * b.P > 1.05 * co2Frost(b.T), 'gás carbônico no ar abaixo do ponto em que congela'); say(b.P > 0.05 && b.cls !== 'lava' && !b.real && holdsAir(b.M, b.r, S) > 1.3, 'ar que a gravidade não segura');
      say(b.T > MELT && !(look.lava > 0.2), 'acima da fusão e desenhado como sólido'); say(look.lava > 0.7 && b.T < 1000, 'mar de lava frio demais'); say(b.bulk === 'aquaria' && at === 'hot' && !(b.P > 1), 'mundo de água perto da estrela e sem vapor'); say(b.cls === 'molten' && !(b.P > 10), 'magma sem atmosfera que o mantenha');
      say(b.cls === 'lava' && b.P < 5 && !b.real && Math.abs(Math.log10(b.P / rockVapor(1.414 * lit))) > 0.6 && b.air[0][0] !== 'Monóxido de carbono', 'vapor de rocha que não segue a temperatura');
    }
    say(at === 'hot' && /gélido$|frio$|temperado/.test(d.heat) && !/dia/.test(d.heat), `perto da estrela e "${d.heat}"`); say(at === 'cold' && /quente|tórrido|temperado|morno|incandescente|escaldante/.test(d.heat), `longe da estrela e "${d.heat}"`);
  } else { say(at === 'cold' && b.T > 262, 'gasoso distante e sem frio'); say(S > 2.5 && b.T < 300, 'gasoso próximo e frio'); say(b.cls === 'icegiant' && S > 0.7, 'gigante de gelo perto da estrela'); say(b.M > 13 * 317.83, 'pesado demais para ser planeta'); }
  if (d.swing) say(!(d.swing[0] < b.T && d.swing[1] > b.T), 'média fora de mínima e máxima');
  if (b.parent) { const a = b.orbit.a / (b.parent.km * 6.6846e-9); say(a < 1.5, 'lua dentro do planeta'); say(b.parent.rings && a < b.parent.rings.out && b.km > 200, 'lua grande dentro dos anéis'); }
  if (b.rings) { say(b.rings.in < 1.05 || b.rings.out <= b.rings.in, 'anel impossível'); say(b.light > 0.36 && /[Gg]elo/.test(b.rings.made ?? ''), 'anel de gelo perto da estrela'); }
  return e;
}
