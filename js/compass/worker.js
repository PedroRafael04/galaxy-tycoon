// Processo paralelo da Bússola Cósmica: procura sem travar a cena e manda o que achou aos poucos. Uma consulta nova cancela a anterior.
import { nameWith } from '../planet/system.js';
import { describeStar } from '../stellar/star.js';
import { Search } from './scan.js';

nameWith((s) => describeStar(s).name);
let turn = 0, search = null, told = 0; const next = new MessageChannel(); // o canal devolve a vez às mensagens da página entre uma fatia e outra
const tell = () => { told = performance.now(); postMessage({ turn, ...search.report() }); };
next.port1.onmessage = ({ data }) => {
  if (data !== turn || !search) return;
  try { const over = search.advance(24); if (over || search.fresh && performance.now() - told > 180 || performance.now() - told > 600) tell(); if (!over) next.port2.postMessage(turn); } catch (e) { postMessage({ turn, error: String(e?.stack ?? e) }); search = null; }
};
onmessage = ({ data: m }) => {
  if (m.more) { if (m.turn !== turn || !search) return; search.more(); }
  else { turn = m.turn; search = m.q ? new Search(m.q) : null; told = 0; }
  if (search) next.port2.postMessage(turn);
};
postMessage({ ready: true });
