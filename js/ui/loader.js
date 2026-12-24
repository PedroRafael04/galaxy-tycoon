// Tela de carregamento: a rosácea de papel-moeda se completa conforme o trabalho anda.
import { guilloche } from './guilloche.js';

const $ = (s) => document.querySelector(s);

export class Loader {
  constructor() { this.bar = $('#l-bar'); this.text = $('#l-text'); this.num = $('#l-num'); this.at = this.base = 0; const draw = () => document.body.classList.contains('loading') && guilloche($('#l-rosette'), 0x6a1a27, '#a9e5c0'); draw(); addEventListener('resize', draw); this.draw = draw; }
  show() { this.at = this.base = 0; document.body.classList.add('loading'); this.draw(); this.set(0, 'Preparando a viagem'); }
  set(x, text) {
    this.at = Math.max(this.at, Math.min(1, x)); const p = Math.round(this.at * 100); // a barra nunca anda para trás
    document.body.style.setProperty('--load', this.at.toFixed(4)); this.bar.setAttribute('aria-valuenow', p); this.num.textContent = `${p}%`; if (text) this.text.textContent = text;
  }
  /** Uma etapa que vale `weight` do total. @returns função (fração da etapa, texto) */
  stage(weight) { const from = this.base; this.base += weight; return (x, text) => this.set(from + weight * Math.max(0, Math.min(1, x)), text); }
  hide() { this.set(1); document.body.classList.remove('loading'); }
}
