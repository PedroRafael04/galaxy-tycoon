// Processo paralelo que constrói blocos de terreno, para a cena não travar. Recebe o corpo uma vez e, depois, um pedido por bloco.
import { makeGround } from '../planet/ground.js';
import { Mason } from '../planet/chunk.js';

let mason = null, body = null;
/** Brilho do mapa real, na mesma proporção que o shader usa. */
function brightness(bitmap) {
  const { width: W, height: H } = bitmap, c = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); c.drawImage(bitmap, 0, 0); const px = c.getImageData(0, 0, W, H).data, data = new Float32Array(W * H);
  for (let i = 0; i < data.length; i++) data[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.55 + px[i * 4 + 2] * 0.15) / 255; return { W, H, data };
}
onmessage = ({ data: m }) => {
  if (m.spec) { body = m.turn; mason = new Mason(makeGround(m.spec, m.map ? brightness(m.map) : null)); return; }
  if (m.turn !== body) return;
  const c = mason.build(m.f, m.level, m.x, m.y); postMessage({ turn: body, id: m.id, c }, [c.pos.buffer, c.low.buffer, c.nrm.buffer, c.lowN.buffer]);
};
