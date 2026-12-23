// Estado da partida e regras econômicas. Nada aqui conhece a interface ou o desenho.
import { START_BALANCE, SAVE_KEY, SAVE_VERSION } from '../config.js';
import { describe } from '../universe/galaxy.js';

const fresh = () => ({ v: SAVE_VERSION, owner: '', balance: START_BALANCE, owned: [], ship: null, commitAt: 0 });

export class Game {
  constructor() { this.data = fresh(); this.listeners = new Set(); this.cloud = null; }

  on(fn) { this.listeners.add(fn); }
  emit() { for (const fn of this.listeners) fn(this); }

  get balance() { return this.data.balance; }
  get owned() { return this.data.owned; }
  deed(id) { return this.data.owned.find((o) => o.id === id); }
  get patrimony() { return this.data.owned.reduce((s, o) => s + o.price, 0); }

  /** Efetiva a compra. Lança erro com mensagem em português se não for possível. */
  buy(g, owner) {
    const { price, name } = describe(g);
    if (this.deed(g.id)) throw new Error('Esta galáxia já é sua.');
    if (price > this.data.balance) throw new Error('Saldo insuficiente para esta galáxia.');
    this.data.balance -= price; this.data.owner = owner;
    this.data.owned.push({ id: g.id, name, price, at: Date.now(), by: owner });
    this.commit();
  }

  /** Zera saldo e propriedades. Mantém o nome do comprador e a posição da nave. */
  resetProgress() { this.data.balance = START_BALANCE; this.data.owned = []; this.commit(); }
  get hasProgress() { return this.data.owned.length > 0 || this.data.balance !== START_BALANCE; }
  hasSave() { return this.data.commitAt > 0 || !!this.data.ship; }

  // ---- Persistência: navegador na hora, nuvem do artefato quando disponível ----
  valid(d) { return d && d.v === SAVE_VERSION && Number.isFinite(d.balance) && Array.isArray(d.owned); }
  loadLocal() {
    try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (this.valid(d)) this.data = d; } catch { /* sem armazenamento local */ }
  }
  saveLocal() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* idem */ } }
  commit() { this.data.commitAt = Date.now(); this.saveLocal(); this.pushCloud(); this.emit(); }

  /** Sincroniza com o banco privado do jogador. A gravação mais recente vence. */
  async connectCloud() {
    try {
      const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
      const uid = db && user && await user.id(); if (!uid) return;
      const doc = db.doc(`data/users/${uid}/save`), snap = await doc.get();
      if (!snap.exists && snap.metadata?.fromCache) return;
      this.cloud = doc;
      const remote = snap.exists ? JSON.parse(snap.data().json) : null;
      if (this.valid(remote) && remote.commitAt > this.data.commitAt) { this.data = remote; this.saveLocal(); this.emit(); return 'loaded'; }
      if (this.data.commitAt > (remote?.commitAt ?? 0)) this.pushCloud();
    } catch (e) { console.warn('Nuvem indisponível; a partida continua salva neste navegador.', e); }
  }
  async pushCloud() {
    if (!this.cloud) return;
    if (this.pushing) { this.again = true; return; }
    this.pushing = true;
    try { do { this.again = false; await this.cloud.set({ json: JSON.stringify(this.data) }); } while (this.again); }
    catch (e) { console.warn('Falha ao salvar na nuvem.', e); }
    this.pushing = false;
  }
}
