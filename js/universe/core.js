// O buraco negro supermassivo do centro de uma galáxia como objeto próprio, que se pode apontar, escolher e visitar.
// Os dados são os da ficha da galáxia (`describe(g).bh`); o objeto só lhe dá identidade: { central, id, g, pos, R }.
// A marca não pode se chamar `core`: nos planetas e luas, `core` é a composição do interior.
import { describe } from './galaxy.js';

const made = new WeakMap(), MARK = '!'; // o id é o da galáxia seguido de "!"
/** Buraco negro central de uma galáxia, ou null se ela não tem. */
export function coreOf(g) {
  const { bh } = describe(g); if (bh.none) return null; let o = made.get(g);
  if (!o) made.set(g, o = { central: true, id: g.id + MARK, g, pos: g.pos, R: bh.rs, name: bh.name ?? 'Buraco negro central' }); return o;
}
export const isCore = (id) => id.endsWith(MARK);
export const coreById = (id, galaxyById) => { const g = galaxyById(id.slice(0, -1)); return g && coreOf(g); };
