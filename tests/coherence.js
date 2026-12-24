// Regras que nenhum mundo sorteado pode quebrar. Usado pelos testes e pelas auditorias.
import { describeBody } from '../js/planet/describe.js';
import { AGES, habitable, isGas, placeOf } from '../js/planet/physics.js';

/** @returns {string[]} contradições encontradas na ficha do corpo `b` (vazia se tudo fecha) */
export function contradictions(b, loose = !!b.real) {
  const e = [], d = describeBody(b), gas = isGas(b.cls), age = b.age, star = b.star, at = placeOf(b.light, habitable(star.s), loose), sea = ['terra', 'ocean', 'hycean'].includes(b.cls), say = (bad, text) => bad && e.push(text), S = b.light;
  say(!(age > 0), 'idade inválida'); say(age >= star.age, 'mais velho que a estrela'); say(b.parent && b.cls !== 'captured' && age > b.parent.age, 'lua mais velha que o planeta');
  if (!gas) {
    say(age < AGES.air && b.P > 1e-7 && b.cls !== 'lava', 'novo demais para ter ar'); say(age < AGES.sea && sea, 'novo demais para ter mar'); say(age < AGES.microbes && b.bio > 0, 'novo demais para ter vida'); say(age < AGES.plants && b.bio === 2, 'novo demais para ter florestas');
    say(sea && at !== 'mild', 'mar fora da zona habitável'); say(sea && (b.T < 255 || b.T > 330), 'mar congelado ou fervendo'); say(sea && b.P < 0.1, 'mar sem pressão'); say(sea && star.s.kind !== 'ms' && star.s.kind !== 'sub', 'mar em volta de estrela gigante ou morta'); say(sea !== (b.water > 0 && b.cls !== 'snowball'), 'água na ficha e classe não combinam');
    say(at === 'hot' && b.P > 1e-3 && b.T < 330, 'perto da estrela, com ar e ameno'); say(at === 'cold' && b.T > 262, 'longe da estrela e sem frio'); say(['ice', 'cracked', 'titan'].includes(b.cls) && S > 0.45, 'gelo perto da estrela'); say(b.cls === 'snowball' && (at === 'hot' || b.T > 262), 'glacial sem frio');
    say(['lava', 'mercurial', 'venus', 'steam', 'molten'].includes(b.cls) && at === 'cold', 'classe quente longe da estrela'); say(b.cls === 'molten' && age > AGES.crust, 'derretido depois de velho'); say(b.cls === 'hadean' && age > AGES.air, 'primordial depois de velho');
    say(b.T < 278.5 * S ** 0.25 * 0.6, 'mais frio do que a luz permite'); say(!(b.P > 0.01) && b.tidal < 0.3 && b.cls !== 'molten' && b.T > Math.max(56, 278.5 * S ** 0.25 + 33), 'mais quente que a luz permite, sem ar');
    say(at === 'hot' && /gélido$|frio$|temperado/.test(d.heat) && !/dia/.test(d.heat), `perto da estrela e "${d.heat}"`); say(at === 'cold' && /quente|tórrido|temperado|morno|incandescente|escaldante/.test(d.heat), `longe da estrela e "${d.heat}"`);
  } else { say(at === 'cold' && b.T > 262, 'gasoso distante e sem frio'); say(S > 2.5 && b.T < 300, 'gasoso próximo e frio'); say(b.cls === 'icegiant' && S > 0.7, 'gigante de gelo perto da estrela'); say(b.M > 13 * 317.83, 'pesado demais para ser planeta'); }
  if (d.swing) say(!(d.swing[0] < b.T && d.swing[1] > b.T), 'média fora de mínima e máxima');
  if (b.parent) { const a = b.orbit.a / (b.parent.km * 6.6846e-9); say(a < 1.5, 'lua dentro do planeta'); say(b.parent.rings && a < b.parent.rings.out && b.km > 200, 'lua grande dentro dos anéis'); }
  if (b.rings) { say(b.rings.in < 1.05 || b.rings.out <= b.rings.in, 'anel impossível'); say(b.light > 0.36 && /[Gg]elo/.test(b.rings.made ?? ''), 'anel de gelo perto da estrela'); }
  return e;
}
