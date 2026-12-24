// A cor de uma galáxia distante: a expansão do universo estica a luz dela, que sai do branco ou do azul para o amarelo, o laranja e o vermelho.
//
// O desvio z é o real, medido entre a galáxia e a nave (cosmology.js). Em uma estrela ou galáxia comum, a luz de comprimento L cai
// como exp(-z·k/L) (lei de Wien): o azul some primeiro, depois o verde. Licença poética: `stretch` realça os desvios pequenos, para
// que a mudança de cor acompanhe a viagem inteira, e não só os últimos bilhões de anos-luz.
import { redshift } from './cosmology.js';

const FADE = [0.1, 0.98, 2.25]; // quanto cada cor perde por unidade de desvio esticado: vermelho, verde, azul
const stretch = (z) => 2.1 * Math.max(0, z) ** 0.4;
const NONE = 4e6;               // mais perto do que isto, em anos-luz, a cor é a verdadeira
const MOST = 3.8;               // no horizonte observável o desvio é infinito; aqui ele satura em um vermelho profundo, para nada sumir do céu
/** Desvio esticado para uma distância em anos-luz. */
export const shiftAt = (ly) => { if (ly <= NONE) return 0; const s = stretch(redshift(ly)) - stretch(redshift(NONE)); return MOST * (1 - Math.exp(-Math.max(0, s) / MOST * (1 + Math.max(0, s) * 0.12))); };

/** Multiplicadores [vermelho, verde, azul] da luz de uma galáxia a `ly` anos-luz da nave. */
export function tintAt(ly) {
  const s = shiftAt(ly); if (!s) return [1, 1, 1];
  const c = FADE.map((k) => Math.exp(-k * s)), lum = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]; return c.map((x) => x * lum ** -0.6); // o olho compensa parte da luz perdida
}

const NAMES = [[0.05, 'cor original'], [0.22, 'levemente amarelada'], [0.6, 'amarelada'], [1.2, 'alaranjada'], [2, 'laranja-avermelhada'], [Infinity, 'vermelha']];
/** Como ela aparece vista da nave, em palavras. */
export const lookFrom = (ly) => NAMES.find(([s]) => shiftAt(ly) <= s)[1];

// A mesma conta para os pontos, no shader: uma tabela por meia oitava de distância
const FIRST = 21, STEPS = 32, table = Array.from({ length: STEPS }, (_, i) => shiftAt(2 ** (FIRST + i / 2)));
/** Função GLSL `vec3 redden(float ly)`, gerada desta tabela. */
export const REDDEN_GLSL = /* glsl */`
const float SHIFT[${STEPS}]=float[${STEPS}](${table.map((x) => x.toFixed(5)).join(',')});
vec3 redden(float ly){ float x=clamp((log2(max(ly,1.))-${FIRST}.)*2.,0.,${STEPS - 1}.); int i=int(min(x,${STEPS - 2}.)); float s=mix(SHIFT[i],SHIFT[i+1],x-float(i));
  vec3 c=exp(-s*vec3(${FADE.map((x) => x.toFixed(3)).join(',')})); return c*pow(dot(c,vec3(.3,.55,.15)),-.6); }
`;
