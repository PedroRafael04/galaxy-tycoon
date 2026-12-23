// Letreiro de chegada: o nome da galáxia ocupa a área que os painéis deixam livre, no maior tamanho que couber.
const $ = (s) => document.querySelector(s);
const MIN = 16, MAX = 150, GAP = 20;

export class Arrival {
  constructor() {
    this.el = $('#arrival'); this.name = $('#a-name'); this.count = $('#a-count');
    const refit = () => { if (this.el.classList.contains('show')) this.fit(); };
    // Abrir ou fechar um painel muda o tamanho dele: o letreiro se reajusta mesmo no meio da animação
    const watch = new ResizeObserver(refit); for (const s of ['#drawer', '#dossier', '#bar', '#helm']) watch.observe($(s));
    addEventListener('resize', refit); document.fonts?.ready.then(refit);
    this.el.addEventListener('animationend', () => this.el.classList.remove('show'));
  }

  show(name, count) {
    this.name.textContent = name; this.count.textContent = count;
    this.el.classList.remove('show'); void this.el.offsetWidth; this.el.classList.add('show'); this.fit();
  }

  /** Retângulo livre entre a barra, os instrumentos e os painéis abertos. */
  free() {
    const W = innerWidth, H = innerHeight, box = (s) => { const r = $(s).getBoundingClientRect(); return r.width && r.height ? r : null; };
    const f = { left: 0, right: W, top: box('#bar')?.bottom ?? 0, bottom: box('#helm')?.top ?? H };
    for (const r of [box('#drawer'), box('#dossier')]) {
      if (!r) continue;
      if (r.width > W * 0.6) f.bottom = Math.min(f.bottom, r.top); // no celular o painel é uma folha que sobe de baixo
      else if (r.left + r.right < W) f.left = Math.max(f.left, r.right); else f.right = Math.min(f.right, r.left);
    }
    return f;
  }

  fit() {
    const f = this.free(), { el, name, count } = this, w = Math.max(80, f.right - f.left - 2 * GAP), h = Math.max(40, f.bottom - f.top - 2 * GAP);
    Object.assign(el.style, { left: `${f.left + GAP}px`, right: `${innerWidth - f.right + GAP}px`, top: `${f.top + GAP}px`, bottom: `${innerHeight - f.bottom + GAP}px` });
    const room = h * 0.72; // o resto é da contagem de estrelas
    const largest = (wrap) => {
      name.style.whiteSpace = wrap ? 'normal' : 'nowrap'; name.style.width = wrap ? `${w}px` : 'max-content';
      let lo = MIN, hi = MAX;
      for (let i = 0; i < 8; i++) { const s = (lo + hi) / 2; name.style.fontSize = `${s}px`; if ((wrap ? name.scrollWidth : name.offsetWidth) <= w && name.offsetHeight <= room) lo = s; else hi = s; }
      return Math.floor(lo);
    };
    const broken = largest(true), whole = largest(false), wrap = broken > whole * 1.3, size = wrap ? broken : whole; // só quebra a linha se a letra ganhar bastante
    if (wrap) { name.style.whiteSpace = 'normal'; name.style.width = `${w}px`; }
    name.style.fontSize = `${size}px`;
    let c = Math.min(28, Math.max(15, size * 0.26)); count.style.fontSize = `${c}px`;
    if (count.offsetWidth > w) count.style.fontSize = `${Math.floor(c * w / count.offsetWidth)}px`;
  }
}
