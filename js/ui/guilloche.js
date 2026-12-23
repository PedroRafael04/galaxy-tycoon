// Guilhochê: a rosácea de papel-moeda, única para cada galáxia (mesma semente, mesmo desenho).
import { makeRng } from '../core/rng.js';

export function guilloche(canvas, seed, ink) {
  const box = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
  const w = canvas.width = Math.max(1, box.width * k), h = canvas.height = Math.max(1, box.height * k);
  const c = canvas.getContext('2d'), rng = makeRng(seed ^ 0x6011), R = Math.max(w, h) * 0.5;
  c.strokeStyle = ink; c.lineWidth = 0.7 * k; c.globalAlpha = 0.5;
  for (let ring = 0; ring < 3; ring++) {
    const n = rng.int(5, 13), m = rng.int(2, 6) * n + rng.int(1, 4), a = 0.16 + ring * 0.27, b = rng.range(0.07, 0.13), e = rng.range(0.015, 0.05), lines = 16;
    for (let i = 0; i < lines; i++) {
      const p = (i / lines) * 6.2832; c.beginPath();
      for (let j = 0; j <= 720; j++) {
        const t = (j / 720) * 6.2832, r = R * (a + b * Math.cos(n * t + p) + e * Math.cos(m * t - p));
        c.lineTo(w / 2 + Math.cos(t) * r, h / 2 + Math.sin(t) * r);
      }
      c.stroke();
    }
  }
}
