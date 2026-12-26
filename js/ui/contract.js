// Contrato de compra: assinar, pagar, receber o selo.
import { describe } from '../universe/galaxy.js';
import { bigOf, dist, esc, money, num, sci } from '../core/format.js';
import { guilloche } from './guilloche.js';

const $ = (s) => document.querySelector(s);
const INK = '#0f3b2e';

export class Contract {
  constructor(game, act) {
    this.game = game; this.act = act; this.el = $('#contract'); this.pad = $('#c-pad');
    const p = this.pad; let on = false;
    const at = (e) => { const b = p.getBoundingClientRect(); return [(e.clientX - b.left) * p.width / b.width, (e.clientY - b.top) * p.height / b.height]; };
    p.addEventListener('pointerdown', (e) => { if (this.stage) return; on = true; p.setPointerCapture(e.pointerId); const c = this.ctx(); c.beginPath(); c.moveTo(...at(e)); });
    p.addEventListener('pointermove', (e) => { if (!on) return; const c = this.ctx(); c.lineTo(...at(e)); c.stroke(); this.drawn = true; this.sync(); });
    p.addEventListener('pointerup', () => { on = false; });
    $('#c-owner').addEventListener('input', () => { if (this.typed) this.clearPad(); this.sync(); });
    $('#c-auto').addEventListener('click', () => this.autoSign());
    $('#c-clear').addEventListener('click', () => { this.clearPad(); this.sync(); });
    $('#c-form').addEventListener('submit', (e) => { e.preventDefault(); this.next(); });
    $('#c-close').addEventListener('click', () => this.el.close());
  }

  ctx() { const c = this.pad.getContext('2d'); c.strokeStyle = c.fillStyle = '#15306b'; c.lineWidth = 3.2; c.lineCap = c.lineJoin = 'round'; return c; }
  clearPad() { this.ctx().clearRect(0, 0, this.pad.width, this.pad.height); this.drawn = this.typed = false; }
  async autoSign() {
    const name = $('#c-owner').value.trim(); if (!name) { $('#c-owner').focus(); $('#c-msg').textContent = 'Escreva o nome do comprador primeiro.'; return; }
    try { await document.fonts.load('64px "Mr De Haviland"'); } catch { /* usa a cursiva do sistema */ }
    this.clearPad(); const c = this.ctx(); let size = 92;
    do { c.font = `${size}px "Mr De Haviland", "Segoe Script", cursive`; size -= 4; } while (c.measureText(name).width > this.pad.width - 60 && size > 20);
    c.fillText(name, 30, 98); this.drawn = this.typed = true; this.sync();
  }

  open(g) {
    this.g = g; const d = describe(g), deed = this.game.deed(g.id);
    this.stage = deed ? 2 : 0;
    $('#c-title').textContent = d.name; $('#c-code').textContent = `${d.code}, ${d.family.toLowerCase()}${d.real ? '' : ' ' + d.hubble}`;
    $('#c-price').textContent = money(deed?.price ?? d.price);
    $('#c-raw').textContent = `US$ ${sci(deed?.price ?? d.price)}`;
    const top = [...d.resources].sort((a, b) => b.value - a.value).slice(0, 4).map((r) => r.name.toLowerCase());
    $('#c-text').innerHTML = `
      <p>O <b>Registro Geral do Universo Observável</b> transfere ao comprador a posse plena da galáxia <b>${esc(d.name)}</b>, situada a ${d.earthDistance ? dist(d.earthDistance) : '0 ano-luz'} da Terra.</p>
      <ol><li>A propriedade abrange ${bigOf(d.starCount, 'estrelas')}, um diâmetro de ${dist(d.diameter)} e todo o gás, poeira e matéria escura que as acompanham.</li>
      <li>${d.bh.none ? 'Nenhum buraco negro central é conhecido nesta galáxia. Se um for descoberto, ele pertence ao comprador.' : `Inclui o buraco negro central, de ${bigOf(d.bh.mass, 'massas solares')} e spin ${num(d.bh.spin, 2)}. O vendedor não recupera bens que cruzem o horizonte de eventos.`}</li>
      <li>O preço corresponde ao valor de mercado dos recursos naturais, com destaque para ${top.slice(0, -1).join(', ')} e ${top.at(-1)}.</li>
      <li>A entrega é imediata, em qualquer referencial.</li></ol>`;
    $('#c-owner').value = deed?.by ?? this.game.data.owner; this.clearPad();
    this.el.classList.remove('stamped'); this.el.showModal(); this.el.scrollTop = 0;
    guilloche($('#c-rosette'), g.seed, INK); const photo = () => { if (this.g === g && this.el.open && this.act.thumb(g, $('#c-thumb')) === false) requestAnimationFrame(photo); }; $('#c-thumb').getContext('2d').clearRect(0, 0, 180, 180); photo(); // a foto chega alguns quadros depois
    if (deed) this.autoSign();
    this.sync();
  }

  sync() {
    const s = this.stage, price = describe(this.g).price, short = price - this.game.balance, name = $('#c-owner').value.trim();
    const b = $('#c-go'), deed = this.game.deed(this.g.id);
    $('#c-owner').disabled = s > 0; $('#c-tools').hidden = s > 0;
    $('#c-pay').hidden = s !== 1; $('#c-date').textContent = new Date(deed?.at ?? Date.now()).toLocaleDateString('pt-BR', { dateStyle: 'long' });
    this.el.classList.toggle('stamped', s === 2);
    if (s === 0) { b.textContent = 'Assinar contrato'; b.disabled = short > 0 || !name || !this.drawn; $('#c-msg').textContent = short > 0 ? `Faltam ${money(short)} para fechar este negócio.` : !name ? 'Informe o nome do comprador e assine acima.' : !this.drawn ? 'Assine na linha ou use o nome digitado.' : ''; }
    if (s === 1) { b.textContent = 'Efetuar pagamento'; b.disabled = false; $('#c-msg').textContent = '';
      $('#c-before').textContent = money(this.game.balance); $('#c-cost').textContent = '− ' + money(price); $('#c-after').textContent = money(this.game.balance - price); }
    if (s === 2) { b.textContent = 'Visitar a galáxia'; b.disabled = false; $('#c-msg').textContent = 'Pagamento confirmado. A galáxia está no seu catálogo de propriedades.'; }
  }

  next() {
    if (this.stage === 0) this.stage = 1;
    else if (this.stage === 1) {
      try { this.game.buy(this.g, $('#c-owner').value.trim()); this.stage = 2; } catch (e) { $('#c-msg').textContent = e.message; return; }
    } else { this.el.close(); this.act.visit(this.g); return; }
    this.sync(); $('#c-go').scrollIntoView({ block: 'nearest' });
  }
}
