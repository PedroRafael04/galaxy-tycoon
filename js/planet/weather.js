// O tempo de cada mundo: a camada de nuvens em metros, o que cai dela e com que força venta. Só números, sem Three.js nem DOM.
import { LY_M } from '../config.js';
import { airOf, lookOf } from './looks.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const THIN = 3, GAS = 2, FULL = 1, BROKEN = 0; // cirros, topo de gigante gasoso, céu fechado e nuvens separadas

/**
 * Camada de nuvens de um corpo, ou null.
 * @returns { kind, base, top: metros sobre o raio médio; range: até onde elas têm volume; sigma: opacidade por metro; tile: tamanho do desenho }
 */
export function layerOf(b) {
  if (b.layer !== undefined) return b.layer; const o = lookOf(b), R = b.R * LY_M, c = o.clouds; let kind, base, top;
  if (o.mode === 'gas') { kind = GAS; base = 0; top = clamp(R * 0.001, 15e3, 80e3); }
  else if (o.mode === 'rock' || !(c?.cover > 0) || !airOf(b)) return b.layer = null;
  else { const h = c.height * R; if (c.style) { kind = FULL; base = Math.max(h * 0.74, h - 3e4); top = h * 1.02; } else if (b.cls === 'mars' || b.cls === 'desert') { kind = THIN; base = h * 0.7; top = h; } else { kind = BROKEN; base = h * 0.12; top = h * 0.95; } }
  const thick = top - base; return b.layer = { kind, base, top, range: Math.min(R * 0.3, Math.max(6e4, thick * 12)), sigma: (kind === THIN ? 1.2 : kind === FULL ? 90 : 70) / thick, tile: thick * (kind === GAS ? 1.5 : 1.35) };
}

/** Altura em que a nave flutua sobre as nuvens de um gigante gasoso e a menor a que ela desce, em metros. */
export const hoverOf = (b) => { const { top } = layerOf(b); return { floor: top * 0.16, rest: top * 0.62 }; };

/**
 * O que pode cair do céu.
 * @returns { fall: 'water' | 'methane' | 'acid' | 'ash' | 'dust', share: parte das nuvens que chove, bolts: raios por minuto perto da nave, wind: m/s } ou null
 */
export function weatherOf(b) {
  if (b.weather !== undefined) return b.weather; const l = layerOf(b), o = lookOf(b); let w = null;
  if (o.mode === 'gas') w = { fall: null, share: 0.4, bolts: 10, wind: 60 };
  else if (b.cls === 'mars' || b.cls === 'desert') w = b.P > 1e-3 ? { fall: 'dust', share: 0.42, bolts: 0, wind: 22 } : null;
  else if (!l) w = null;
  else if (b.cls === 'venus') w = { fall: 'acid', share: 0.4, bolts: 5, wind: 4 };
  else if (b.cls === 'titan') w = { fall: 'methane', share: 0.3, bolts: 0, wind: 3 };
  else if (o.lava > 0) w = { fall: 'ash', share: 0.75, bolts: 7, wind: 9 };
  else w = { fall: 'water', share: b.cls === 'steam' || b.cls === 'hycean' ? 0.6 : 0.5, bolts: b.cls === 'snowball' ? 0 : 7, wind: 9 };
  return b.weather = w;
}

/** Temperatura do ar em um lugar, em kelvins: cai para os polos e com a altura. @param z seno da latitude @param h metros */
export const airTemp = (b, z, h = 0) => (b.T ?? 288) + (b.locked ? 0 : 14 - 42 * z * z) - Math.max(0, h) * 0.0065 * clamp(b.gravity ?? 1, 0.3, 2);
/** Quanto da água que cai é neve, de 0 a 1. */
export const snowAt = (b, z, h) => 1 - smooth(272, 276, airTemp(b, z, h));
/** Velocidade de queda de gotas, flocos e cinzas, em m/s: menor onde a gravidade é fraca ou o ar é denso. */
export const fallSpeed = (b, kind, snow = 0) => ({ dust: 0.4, ash: 1.6, methane: 9, acid: 9, water: 9 * (1 - snow) + 1.4 * snow }[kind] ?? 0) * clamp(Math.sqrt(Math.max(0.05, b.gravity ?? 1) / clamp((b.P ?? 1) * 288 / (b.T ?? 288), 0.2, 60)), 0.12, 2.5);
