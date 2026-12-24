// Designações de catálogo das estrelas geradas, no estilo alfanumérico das agências espaciais: "HZS KQ4827-M7B3".
//
// A sigla diz em que levantamento a estrela entrou, conforme o tipo dela. O código é o número da estrela embaralhado,
// e a conta tem volta: nunca há dois iguais na mesma galáxia, e digitar o código na busca leva à estrela certa.
import { hash } from '../core/rng.js';

/** WR, WD, PSR e LBV são siglas usadas na astronomia; os demais levantamentos são do jogo, para não imitar catálogos reais como HD e TOI. */
export const CATALOGS = {
  RDS: 'Red Dwarf Survey, anãs vermelhas', HZS: 'Habitable Zone Survey, estrelas parecidas com o Sol', OBA: 'OBA Catalog, estrelas quentes e brancas',
  RGC: 'Red Giant Catalog, estrelas que já deixaram a fase estável', CSC: 'Carbon Star Catalog, estrelas de carbono', CEP: 'Cepheid Catalog, variáveis pulsantes',
  SGC: 'Supergiant Catalog, supergigantes', LBV: 'Luminous Blue Variables, variáveis azuis luminosas', WR: 'Wolf-Rayet, estrelas sem o hidrogênio externo',
  WD: 'White Dwarfs, anãs brancas', PSR: 'Pulsating Sources of Radio, pulsares', MGR: 'Magnetar Registry, magnetares', INS: 'Isolated Neutron Stars, estrelas de nêutrons sem pulsos', BHC: 'Black Hole Catalog, buracos negros estelares',
};
const BY_KIND = { sub: 'RGC', rgb: 'RGC', clump: 'RGC', hb: 'RGC', agb: 'RGC', bright: 'OBA', carbon: 'CSC', cepheid: 'CEP', bsg: 'SGC', ysg: 'SGC', rsg: 'SGC', lbv: 'LBV', wr: 'WR', wd: 'WD', bh: 'BHC' };

/** Sigla do levantamento para um estado evolutivo (ver evolution.js). */
export function catalogOf({ kind, T, period, magnetar }) {
  if (kind === 'ns') return magnetar ? 'MGR' : period < 5 ? 'PSR' : 'INS';
  return BY_KIND[kind] ?? (T < 3900 ? 'RDS' : T < 7300 ? 'HZS' : 'OBA');
}

const LETTERS = 'ABCDFGHJKLMNPQRSTVWXYZ', B = LETTERS.length; // sem vogais (fora o A), para não formar palavras
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
const mod = (a, m) => ((a % m) + m) % m;
function inverse(a, m) { let [r, s, x, y] = [m, a, 0n, 1n]; while (s) { const q = r / s; [r, s] = [s, r - q * s]; [x, y] = [y, x - q * y]; } return mod(x, m); }

/** Códigos das `count` estrelas geradas de uma galáxia, cujos números começam em `first`. */
export class Codes {
  constructor(seed, first, count) {
    this.first = first; this.count = count; const m = this.m = BigInt(Math.max(1, count));
    // Embaralhamento reversível, x -> a·x + b (mod m). Com a perto da razão áurea, estrelas vizinhas recebem códigos bem diferentes.
    let a = BigInt(Math.floor(count * (0.6 + 0.03 * hash(seed, 0xc0de) / 2 ** 32))) || 1n; while (gcd(a, m) !== 1n) a++;
    this.a = a; this.b = BigInt(hash(seed, 0xc0df)) % m; this.back = inverse(a, m);
    this.lead = count > 1e4; this.tail = 0; // só o comprimento que a galáxia precisa
    for (let room = 1e4 * B * B; room < count; room *= this.tail % 2 ? B : 10) this.tail++;
  }

  encode(number) {
    let x = Number((this.a * BigInt(number - this.first) + this.b) % this.m);
    const take = (n) => { const r = x % n; x = Math.floor(x / n); return r; };
    let s = String(take(1e4)).padStart(4, '0'); if (this.lead) s = LETTERS[take(B)] + LETTERS[take(B)] + s;
    for (let i = 0; i < this.tail; i++) s += (i ? '' : '-') + (i % 2 ? take(10) : LETTERS[take(B)]);
    return s;
  }

  /** Número da estrela com este código, ou null. Aceita minúsculas e dispensa espaços e hífen. */
  decode(text) {
    const s = text.toUpperCase().replace(/[\s-]/g, ''), n = this.lead ? 2 : 0;
    if (s.length !== 4 + n + this.tail) return null;
    let x = 0, unit = 1; const put = (v, base) => { if (!(v >= 0)) x = NaN; x += v * unit; unit *= base; }, letter = (c) => { const i = LETTERS.indexOf(c); return i < 0 ? NaN : i; }, digit = (c) => (/^\d+$/.test(c) ? +c : NaN);
    put(digit(s.slice(n, n + 4)), 1e4); if (n) { put(letter(s[0]), B); put(letter(s[1]), B); }
    for (let i = 0; i < this.tail; i++) { const c = s[n + 4 + i]; if (i % 2) put(digit(c), 10); else put(letter(c), B); }
    return x < this.count ? Number(mod((BigInt(x) - this.b) * this.back, this.m)) + this.first : null;
  }
}
