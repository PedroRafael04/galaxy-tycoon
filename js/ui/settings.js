// Menu de configurações: três abas, com efeito imediato. As opções e os limites vêm de js/game/settings.js.
import { LANGUAGES, OPTIONS, advised } from '../game/settings.js';
import { num } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const FOUR = [['low', 'Baixo'], ['mid', 'Médio'], ['high', 'Alto'], ['ultra', 'Ultra']], NAME = Object.fromEntries(FOUR);

const pick = (key, label, list, help = '') => `<fieldset class="opt pick" data-key="${key}"><legend>${label}</legend><div>${list.map(([v, t]) => `<label><input type="radio" name="o-${key}" value="${v}"><span>${t}</span></label>`).join('')}</div>${help && `<small>${help}</small>`}</fieldset>`;
const flag = (key, label, help = '') => `<div class="opt flag" data-key="${key}"><label><span>${label}</span><input type="checkbox" role="switch"></label>${help && `<small>${help}</small>`}</div>`;
const range = (key, label, help = '') => { const o = OPTIONS[key]; return `<div class="opt range" data-key="${key}"><label for="o-${key}">${label}</label><output for="o-${key}"></output><input id="o-${key}" type="range" min="${o.min}" max="${o.max}" step="${o.step}">${help && `<small>${help}</small>`}</div>`; };
const UNIT = { scale: '%', ui: '%', glass: '%', fov: '°' };

const PAGES = {
  lang: () => `<div class="opt"><label for="o-lang">Idioma do jogo</label><select id="o-lang" data-key="lang">${LANGUAGES.map((l) => `<option value="${l.id}"${l.ready ? '' : ' disabled'}>${l.name}${l.ready ? '' : ' (em breve)'}</option>`).join('')}</select></div>`,
  graphics: () => `${pick('preset', 'Predefinição', FOUR)}<p id="o-preset" class="note" role="status"></p>
    <h3>Resolução</h3>
    ${range('scale', 'Resolução da imagem')}<p id="o-size" class="note"></p>
    ${flag('auto', 'Ajuste automático', 'Baixa a resolução e o detalhe quando o jogo trava e devolve quando há folga.')}
    ${pick('fps', 'Limite de quadros por segundo', [[0, 'Sem limite'], [30, '30'], [60, '60'], [120, '120']], 'Um limite poupa bateria e deixa o computador mais silencioso.')}
    <div class="opt flag"><label><span>Tela cheia</span><input id="o-full" type="checkbox" role="switch"></label><small id="o-fullnote"></small></div>
    <h3>Qualidade</h3>
    ${pick('stars', 'Estrelas no céu', FOUR, 'Quantas aparecem dentro de uma galáxia. Pesa mais no processador.')}
    ${pick('volumes', 'Galáxias e nebulosas', FOUR, 'Nitidez do gás e quantas galáxias aparecem em 3D. É o que mais pesa na placa de vídeo.')}
    ${pick('planets', 'Planetas, luas e anéis', FOUR, 'Detalhe das superfícies e quantidade de rochas nos cinturões.')}
    ${pick('glow', 'Brilho em volta das luzes', [['off', 'Nenhum'], ['soft', 'Suave'], ['normal', 'Normal'], ['strong', 'Forte']])}
    ${flag('warp', 'Riscos em alta velocidade', matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Seu sistema pede menos movimento, e por isso o efeito fica desligado.' : '')}
    ${range('fov', 'Campo de visão', 'Mais aberto mostra mais céu e aumenta a sensação de velocidade.')}
    <h3>Interface</h3>
    ${range('ui', 'Tamanho dos textos e botões', 'Em telas estreitas, cresce só até onde cabe.')}${range('glass', 'Opacidade dos painéis')}
    ${pick('names', 'Nomes sobre os objetos', [['all', 'Todos'], ['selected', 'Só o selecionado'], ['none', 'Nenhum']])}
    ${flag('arrival', 'Letreiro ao chegar', 'Nome da galáxia ou do sistema no centro da tela.')}
    ${flag('meter', 'Contador de quadros (FPS)', 'Só o número, no alto da tela.')}
    ${flag('perf', 'Medidor de desempenho', 'Tempo da placa e do processador, resolução e terreno. Tecla M.')}`,
  sound: () => `<p class="note">O jogo ainda não tem som. Os controles abaixo passam a funcionar quando ele chegar.</p>${['Volume geral', 'Música', 'Efeitos'].map((t) => `<div class="opt range"><label>${t}<input type="range" min="0" max="100" value="100" disabled></label></div>`).join('')}`,
};

export class SettingsMenu {
  constructor(settings, engine) {
    this.settings = settings; this.engine = engine; this.el = $('#settings'); this.body = $('#o-body'); this.tab = 'graphics';
    for (const b of document.querySelectorAll('#o-tabs button')) b.onclick = () => this.show(b.dataset.page);
    $('#o-tabs').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const all = [...e.currentTarget.children]; e.preventDefault(); const b = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; b.focus(); this.show(b.dataset.page); });
    $('#o-close').onclick = $('#o-done').onclick = () => this.el.close(); $('#o-reset').onclick = () => settings.reset();
    this.el.addEventListener('close', () => { document.body.classList.remove('tuning'); clearInterval(this.clock); });
    const read = (e, settled) => {
      const t = e.target; if (t.id === 'o-full') return settled && this.fullscreen(t.checked); const key = t.closest('[data-key]')?.dataset.key; if (!key || t.type === 'radio' && !t.checked) return;
      if (key === 'preset') return settings.use(t.value);
      if (t.type === 'range') this.label(key, +t.value); if (!settled && (key === 'scale' || key === 'ui')) return; // estas duas mudam a tela inteira: só ao soltar
      settings.set({ [key]: t.type === 'checkbox' ? t.checked : t.type === 'range' || key === 'fps' ? +t.value : t.value });
    };
    this.body.addEventListener('input', (e) => read(e, false)); this.body.addEventListener('change', (e) => read(e, true));
    document.addEventListener('fullscreenchange', () => this.fill()); settings.on(() => this.fill());
  }

  open() { this.show(this.tab); document.body.classList.add('tuning'); this.el.showModal(); this.body.scrollTop = 0; clearInterval(this.clock); this.clock = setInterval(() => this.size(), 500); }
  show(tab) {
    if (tab !== this.tab || !this.body.firstChild) { this.body.innerHTML = PAGES[tab](); this.body.scrollTop = 0; } this.tab = tab;
    for (const b of document.querySelectorAll('#o-tabs button')) { const on = b.dataset.page === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) this.body.setAttribute('aria-labelledby', b.id); } this.fill();
  }
  label(key, v) { const o = this.body.querySelector(`[data-key="${key}"] output`); if (o) o.textContent = `${v}${UNIT[key]}`; }

  /** Põe nos controles o que está valendo. */
  fill() {
    const { data, preset, gpu } = this.settings;
    for (const row of this.body.querySelectorAll('[data-key]')) {
      const key = row.dataset.key, v = key === 'preset' ? preset : data[key]; if (row.tagName === 'SELECT') { row.value = v; continue; }
      for (const i of row.querySelectorAll('input')) if (i.type === 'radio') i.checked = i.value === String(v); else if (i.type === 'checkbox') i.checked = v; else { i.value = v; this.label(key, v); }
    }
    const say = $('#o-preset'); if (!say) return;
    say.textContent = `${preset ? '' : 'Personalizado: as opções abaixo não seguem nenhuma predefinição. '}Sugestão para a sua placa: ${NAME[advised(gpu)]}${gpu === 'dedicated' ? ', ou Ultra se ela for das mais fortes' : ''}.`;
    const full = $('#o-full'), can = document.fullscreenEnabled; full.checked = !!document.fullscreenElement; full.disabled = !can; $('#o-fullnote').textContent = can ? '' : 'Indisponível nesta página. No computador, a tecla F11 do navegador faz o mesmo.'; this.size();
  }
  size() {
    const o = $('#o-size'); if (!o) return; const E = this.engine, now = E.governor.scale; const px = (k) => `${num(Math.round(E.w * k), 0)} × ${num(Math.round(E.h * k), 0)}`;
    o.textContent = `Agora: ${px(E.dpr)} pixels${this.settings.data.auto && now !== 1 ? `, ${now < 1 ? 'reduzida' : 'ampliada'} pelo ajuste automático` : ''}. Sua janela tem ${px(devicePixelRatio || 1)}.`;
  }
  async fullscreen(on) { try { await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()); } catch { this.fill(); $('#o-fullnote').textContent = 'O navegador recusou a tela cheia. No computador, use a tecla F11.'; } }
}
