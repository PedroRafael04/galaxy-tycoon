// Configurações do jogador: o que existe, os valores aceitos, as predefinições e a gravação. Não conhece a interface nem o desenho.
// Ficam só neste navegador, e não na nuvem: o que serve para um computador forte não serve para o celular da mesma pessoa.

export const SETTINGS_KEY = 'galaxy-tycoon/settings';

/** Idiomas. Um dicionário novo entra aqui com `ready: true`. */
export const LANGUAGES = [{ id: 'pt-BR', name: 'Português (Brasil)', ready: true }, { id: 'en', name: 'English', ready: false }];

const LEVELS = ['low', 'mid', 'high', 'ultra'];
/** Opções: lista de valores aceitos, faixa numérica ou liga e desliga. */
export const OPTIONS = {
  lang: { of: LANGUAGES.filter((l) => l.ready).map((l) => l.id), def: 'pt-BR' },
  // Qualidade e resolução: o que as predefinições controlam
  scale: { min: 40, max: 200, step: 5, def: 100 }, stars: { of: LEVELS, def: 'high' }, volumes: { of: LEVELS, def: 'high' }, planets: { of: LEVELS, def: 'high' }, glow: { of: ['off', 'soft', 'normal', 'strong'], def: 'normal' },
  // Preferências: nenhuma predefinição mexe nelas
  auto: { flag: true, def: true }, warp: { flag: true, def: true }, fps: { of: [0, 30, 60, 120], def: 0 }, fov: { min: 45, max: 90, step: 5, def: 60 },
  ui: { min: 80, max: 140, step: 5, def: 100 }, glass: { min: 50, max: 100, step: 5, def: 100 }, names: { of: ['all', 'selected', 'none'], def: 'all' }, arrival: { flag: true, def: true }, perf: { flag: true, def: false }, meter: { flag: true, def: false },
};
/** "Alto" é o jogo como ele foi desenhado. "Baixo" roda em placa integrada antiga, e "Ultra" pede uma placa dedicada forte. */
export const PRESETS = {
  low: { scale: 60, stars: 'low', volumes: 'low', planets: 'low', glow: 'off' },
  mid: { scale: 80, stars: 'mid', volumes: 'mid', planets: 'mid', glow: 'normal' },
  high: { scale: 100, stars: 'high', volumes: 'high', planets: 'high', glow: 'normal' },
  ultra: { scale: 140, stars: 'ultra', volumes: 'ultra', planets: 'ultra', glow: 'normal' },
};

/** O que cada nível significa para o desenho. `high` vale sempre 1, ou a cota original. */
export const DETAIL = {
  stars: { low: 26000, mid: 45000, high: 68000, ultra: 120000 },                // estrelas examinadas por vez
  volumes: { low: { steps: 0.5, size: 0.75, pool: 20 }, mid: { steps: 0.75, size: 0.9, pool: 32 }, high: { steps: 1, size: 1, pool: 44 }, ultra: { steps: 1.6, size: 1.33, pool: 64 } }, // passos dos raios, resolução das nebulosas, galáxias em 3D
  planets: { low: 0.5, mid: 0.8, high: 1, ultra: 2 },                            // abaixo de 0,6 os mapas têm metade do tamanho; acima de 1,5, o dobro
  glow: { off: 0, soft: 0.5, normal: 1, strong: 1.8 },
};

/** Valor aceito mais próximo do pedido, ou o padrão se ele não fizer sentido. */
export function clean(key, value) {
  const o = OPTIONS[key]; if (o.flag) return typeof value === 'boolean' ? value : o.def; if (o.of) return o.of.includes(value) ? value : o.def;
  return Number.isFinite(value) ? Math.max(o.min, Math.min(o.max, Math.round(value / o.step) * o.step)) : o.def;
}
/** Predefinição que corresponde às opções atuais, ou null se o jogador montou a dele. */
export const presetOf = (data) => Object.keys(PRESETS).find((k) => Object.entries(PRESETS[k]).every(([o, v]) => data[o] === v)) ?? null;
/** Ponto de partida conforme a placa que o navegador entregou. */
export const advised = (gpu) => ({ software: 'low', integrated: 'low', entry: 'mid' }[gpu] ?? 'high');
/** Predefinição logo abaixo da atual, para quando a placa não dá conta. Opções montadas à mão vão direto para o Baixo. @returns null se já está no Baixo */
export const lighter = (data) => { const all = Object.keys(PRESETS), at = all.indexOf(presetOf(data)); return at === 0 ? null : all[Math.max(0, at - 1)]; };
export const defaults = (gpu) => ({ ...Object.fromEntries(Object.entries(OPTIONS).map(([k, o]) => [k, o.def])), ...PRESETS[advised(gpu)] });

export class Settings {
  /** @param gpu tipo da placa, de `readGpu` @param store onde gravar, para os testes */
  constructor(gpu, store = globalThis.localStorage) {
    this.gpu = gpu; this.store = store; this.listeners = new Set(); this.data = defaults(gpu); this.touched = false;
    try { const d = JSON.parse(store.getItem(SETTINGS_KEY)); if (d && typeof d === 'object') { this.touched = true; for (const k of Object.keys(OPTIONS)) if (k in d) this.data[k] = clean(k, d[k]); } } catch { /* sem armazenamento ou gravação ilegível: vale o padrão */ }
  }
  on(fn) { this.listeners.add(fn); fn(this.data, Object.keys(OPTIONS)); }
  get preset() { return presetOf(this.data); }
  /** @param change { opção: valor }: aplica, grava e avisa só do que mudou */
  set(change) {
    const keys = Object.keys(change).filter((k) => OPTIONS[k] && this.data[k] !== clean(k, change[k])); if (!keys.length) return; for (const k of keys) this.data[k] = clean(k, change[k]);
    this.touched = true; try { this.store.setItem(SETTINGS_KEY, JSON.stringify(this.data)); } catch { /* vale só até fechar a página */ }
    for (const fn of this.listeners) fn(this.data, keys);
  }
  use(preset) { this.set(PRESETS[preset]); }
  reset() { this.set(defaults(this.gpu)); }
}
