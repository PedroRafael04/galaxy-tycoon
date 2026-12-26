// Galaxy Tycoon: ponto de entrada. Liga universo, desenho, voo, economia e interface.
import * as THREE from 'three';
import { Engine } from './render/engine.js';
import { Ship } from './flight/ship.js';
import { Input } from './flight/input.js';
import { Game } from './game/state.js';
import { PRESETS, Settings, lighter } from './game/settings.js';
import { galaxyById } from './universe/cells.js';
import { describe } from './universe/galaxy.js';
import { coreById, coreOf, isCore } from './universe/core.js';
import { censusOf, starById } from './stellar/census.js';
import { describeStar } from './stellar/star.js';
import { len } from './universe/position.js';
import { pairOf } from './stellar/binary.js';
import { bodyById, nameWith, systemOf } from './planet/system.js';
import { systemCount } from './ui/planet-sheet.js';
import { catalogOf, nebulaById } from './nebula/catalog.js';
import { Dossier } from './ui/dossier.js';
import { Contract } from './ui/contract.js';
import { Drawer } from './ui/drawer.js';
import { Hud } from './ui/hud.js';
import { Arrival } from './ui/arrival.js';
import { Loader } from './ui/loader.js';
import { Perf } from './ui/perf.js';
import { SettingsMenu } from './ui/settings.js';
import { Warmup, breathe } from './render/warmup.js';
import { NATIVE } from './render/gpu.js';
import { START_BALANCE } from './config.js';
import { money, num } from './core/format.js';

const $ = (s) => document.querySelector(s);
const narrow = () => innerWidth < 760, CORE_NEAR = 0.06; // raios da galáxia: a esta distância, o buraco negro central ganha marca e nome
let zoom = 1; // tamanho da interface
const tight = () => innerWidth / zoom < 960; // sem espaço útil entre dois painéis abertos: um substitui o outro

function start() {
  const canvas = $('#space'), game = new Game(), ship = new Ship();
  game.loadLocal();
  const engine = new Engine(canvas), settings = new Settings(engine.tier);
  let selected = null, hovered = null, playing = false, held = false, orbitMode = false, near = null, owned = [], title = 0, inside = null;
  nameWith((s) => describeStar(s).name); const star$ = (id) => starById(id, galaxyById);
  const byId = (id) => (isCore(id) ? coreById(id, galaxyById) : id.includes('/') ? bodyById(id, star$) : id.includes('~') ? nebulaById(id, galaxyById) : id.includes('*') ? starById(id, galaxyById) : galaxyById(id));

  const refreshOwned = () => { owned = game.owned.map((o) => galaxyById(o.id)).filter(Boolean); };
  game.on(refreshOwned); refreshOwned();

  // ---- Ações compartilhadas pela interface ----
  const act = {
    select(g) { selected = g; dossier.show(g); if (g && tight()) drawer.mode && drawer.open(drawer.mode); document.body.classList.toggle('has-dossier', !!g); },
    visit(g) { if (outside()) return; if (g.central) return act.dive(g.g); act.select(g); if (g.body) ship.travelBody(g); else if (g.neb) ship.travelNebula(g); else if (g.star) ship.travelStar(g); else ship.travel(g); closeSmall(); },
    enter(g) { if (outside()) return; act.select(null); ship.travel(g, 'inside'); closeSmall(); },
    host(s) { act.select(s.body ? s.parent ?? s.star : s.g); },
    system(s) { if (outside()) return; const star = s.star === true ? s : s.star, sys = star && systemOf(star); if (!sys?.alive) return; dossier.starTab = 'system'; act.select(star); ship.travelSystem(sys); closeSmall(); },
    byId, systemHere: () => engine.planets.system,
    current: () => inside,
    byNumber: (g, n) => censusOf(g).byNumber(n),
    byCode: (g, code) => censusOf(g).byCode(code),
    nebulae: (g, ok) => { const c = catalogOf(g); if (!c.prepare(40)) return null; const eye = g === inside ? ship.vectorTo(g).map((x) => -x) : [0, 0, 0]; return { counts: c.counts.seen, list: c.nearest(eye, 80, ok).map(([j]) => c.at(j)) }; },
    /** Vizinhança da nave nesta galáxia. kind: 'hole' buracos negros, 'pair' estrelas duplas, 'duo' planetas de duas estrelas. */
    nearStars(g, kind) { const c = censusOf(g), eye = g === inside ? ship.vectorTo(g).map((x) => -x) : c.home ?? [g.R * 0.4, 0, 0]; if (kind === 'hole') return c.nearest(eye, 80, true); const all = c.nearest(eye, 700).filter((s) => pairOf(s)); return (kind === 'duo' ? all.filter((s) => systemOf(s).bodies.some((b) => b.h?.key === 'AB')) : all).slice(0, 80); },
    nebulaByCode: (g, code) => catalogOf(g).search(code),
    dive(g) { if (outside()) return; act.select(coreOf(g) ?? g); if (describe(g).bh.none) return; ship.travel(g, 'hole'); closeSmall(); },
    close() { act.select(null); },
    contract(g) { contract.open(g); },
    /** Pinta o retrato de um objeto. Falso: ainda falta algo, chame de novo no próximo quadro. */
    thumb(g, c) { const { studio, planets, nebulae, galaxies } = engine; return !g || studio.portrait(g.id, c, (x) => (g.central ? studio.core(g.g, x) : g.body ? planets.thumbnail(g, x, studio) : g.neb ? nebulae.thumbnail(g, x, studio) : g.star ? studio.star(g, x) : studio.galaxy(g, x, galaxies))); },
    thumbs: (list, find) => engine.studio.serve(list, (c) => act.thumb(find(c.dataset.thumb), c)),
    recall: (c) => engine.studio.recall(c.dataset.thumb, c),
    distance: (g) => len(ship.vectorTo(g)),
    throttle: (x) => ship.setThrottle(x),
    opened() { if (tight()) act.select(null); },
    /** Galáxias em volta da nave, da mais próxima à mais distante. */
    around() {
      const seen = new Map();
      for (const l of engine.field.levels) if (l.center) for (const g of l.items) { const ly = act.distance(g); if (ly < l.size * 4.5) seen.set(g, ly); }
      return [...seen].map(([g, ly]) => ({ g, ly })).sort((a, b) => a.ly - b.ly).slice(0, 700);
    },
  };
  const outside = () => { if (ship.out) hud.say('Volte à nave antes de viajar'); return !!ship.out; };
  const closeSmall = () => { if (narrow()) { if (drawer.mode) drawer.open(drawer.mode); $('#dossier').hidden = true; } };
  const dossier = new Dossier(game, act), contract = new Contract(game, act), drawer = new Drawer(game, act, byId), hud = new Hud(game, act), arrival = new Arrival(), perf = new Perf(engine, (on) => settings.set({ perf: on }));

  // ---- Seleção: a galáxia visível mais próxima do cursor ----
  const v = new THREE.Vector3();
  function pick(x, y, reach) {
    const cam = engine.camera, inv = cam.quaternion.clone().invert(), t = Math.tan(cam.fov * Math.PI / 360), H = engine.h / 2 / t;
    const at = (rx, ry, rz) => { v.set(rx, ry, rz).applyQuaternion(inv); return v.z >= 0 ? null : [v.x / -v.z * H + engine.w / 2, engine.h / 2 - v.y / -v.z * H]; };
    if (inside) { // dentro de uma galáxia escolhem-se estrelas e o buraco negro central; dentro de um sistema, os corpos vêm antes
      const b = engine.planets.pick(at, x, y, reach, H); if (b) return b;
      const n = engine.star; if (n) { const q = at(...n.rel); if (q && Math.hypot(q[0] - x, q[1] - y) < Math.min(n.R / n.d * H, 1e4)) return n.s; }
      const core = coreOf(inside), r = core && ship.vectorTo(core), d = r && len(r), c = core && at(...r); // o buraco negro central vale mais que as estrelas em volta: de perto, pela sombra inteira
      if (c && Math.hypot(c[0] - x, c[1] - y) < Math.max(d < inside.R * CORE_NEAR ? reach : reach / 2, Math.min(core.R * 2.6 / d * H, 1e4))) return core;
      if (engine.nucleus.shown > 0.5) return null; // junto dele, o céu curvado encobre as estrelas do censo
      const s = engine.stars.pick(at, x, y, reach); let near = Infinity; if (s) { const q = at(...ship.vectorTo(s)); if (q) near = Math.hypot(q[0] - x, q[1] - y); }
      return engine.nebulae.pick(at, x, y, reach, H, near) ?? s;
    }
    if (engine.star) { // no halo: as estrelas em volta, sem atrapalhar o clique na galáxia
      const b = engine.planets.pick(at, x, y, reach, H); if (b) return b; const n = engine.star, q = at(...n.rel); if (q && n.R / n.d * H > 4 && Math.hypot(q[0] - x, q[1] - y) < Math.min(n.R / n.d * H, 1e4)) return n.s;
      const s = engine.stars.pick(at, x, y, reach * 0.4); if (s) return s;
    }
    let best = null, score = Infinity;
    const test = (g, rx, ry, rz, d, faint) => {
      v.set(rx, ry, rz).applyQuaternion(inv); if (v.z >= 0) return;
      const px = Math.hypot(v.x / -v.z * H + engine.w / 2 - x, engine.h / 2 - v.y / -v.z * H - y), r = Math.min(g.R / d * H * 0.8, 400);
      if (px > reach + r) return;
      const s = Math.max(0, px - r) + faint + Math.min(r, 50) * 0.15; if (s < score) { score = s; best = g; }
    };
    for (const e of engine.near ?? []) test(e.g, ...e.rel, e.d, 0);
    for (const l of engine.field.levels) {
      if (!l.live || l.alpha < 0.3) continue;
      const o = l.mat.uniforms.uOffset.value, p = l.pos;
      for (let i = 0; i < l.items.length; i++) {
        const rx = p[i * 3] + o.x, ry = p[i * 3 + 1] + o.y, rz = p[i * 3 + 2] + o.z, d = Math.hypot(rx, ry, rz);
        if (d < 5.6) test(l.items[i], rx, ry, rz, d * l.size, 1 + d);
      }
    }
    return best;
  }

  // ---- Entrada ----
  let hoverAt = 0;
  const input = new Input(canvas, {
    drag(dx, dy, orbit) {
      hovered = null; canvas.style.cursor = '';
      if (ship.trip) return; if (ship.land) orbit = false;
      const k = 1.15 * Math.PI / 180 * engine.camera.fov / engine.h * 1; if (ship.out) return ship.out.drag(dx * k, dy * k);
      const w = engine.planets.closest, c = w && w.d < w.b.R * 3000 ? w.b : engine.star && engine.star.d < engine.star.R * 400 ? engine.star.s : near && near.d < near.g.R * 30 ? near.g : selected;
      if ((orbit || orbitMode && !ship.land) && c) ship.orbit(c, dx * 0.005, dy * 0.005); else ship.rotate(-dx * k, -dy * k, 0); // a vista vai para onde o cursor vai
    },
    click(x, y) { if (playing) act.select(hud.hit(x, y) ?? pick(x, y, 16)); },
    hover(x, y) { if (playing && performance.now() - hoverAt > 90) { hoverAt = performance.now(); hovered = hud.hit(x, y) ?? pick(x, y, 12); canvas.style.cursor = hovered ? 'pointer' : ''; } },
    wheel(d) { if (ship.out) ship.out.zoom(d); else ship.setThrottle(ship.throttle + d); },
    key(code, e) {
      if (code === 'Space') ship.halt();
      if (code === 'KeyG' && selected) act.visit(selected);
      if (code === 'KeyB' && (selected || near)) act.dive(selected ? selected.g ?? selected : near.g);
      if (code === 'KeyI' && (selected || near)) act.enter(selected ? selected.g ?? selected : near.g);
      if (code === 'KeyN') { const s = selected?.star === true ? selected : selected?.star ?? engine.star?.s; if (s) act.system(s); }
      if (code === 'KeyL') toggleLines();
      if (code === 'KeyC') drawer.open('compass');
      if (code === 'KeyP') drawer.open('catalog');
      if (code === 'KeyV') toggleAssist();
      if (code === 'KeyO') toggleOrbit();
      if (code === 'KeyT') landing();
      if (code === 'KeyX') outing();
      if (code === 'KeyM') settings.set({ perf: !settings.data.perf });
      if (code === 'KeyH') document.body.classList.toggle('bare');
      if (code === 'Escape') { if (document.body.classList.contains('bare')) document.body.classList.remove('bare'); else if (drawer.mode) drawer.open(drawer.mode); else if (selected) act.select(null); else { e.preventDefault(); pause(); } } // sem o preventDefault, o mesmo Esc fecharia o menu recém-aberto
    },
  });
  for (const b of document.querySelectorAll('[data-hold]')) input.bind(b, b.dataset.hold);
  const toggleAssist = () => { ship.assist = !ship.assist; $('#b-assist').setAttribute('aria-pressed', ship.assist); };
  const landing = () => { if (ship.out) hud.say('Entre na nave para decolar'); else if (!ship.toggleLanding()) hud.tell(engine.planets.closest?.b); };
  const outing = () => { const r = ship.toggleOuting(engine.planets.terrain), o = ship.out; if (r === 'out') act.select(null); const why = { fly: 'Pouse a nave antes de sair', gas: 'Aqui não há chão para pisar', sea: 'A nave está sobre a água. Pouse em terra firme para sair', far: o && (o.mode === 'rover' ? 'Pare o veículo para sair dele' : `A nave está a ${num(o.toShip, 0)} metros. Chegue mais perto para entrar`) }[r]; if (why) hud.say(why); };
  $('#b-land').onclick = landing; $('#b-out').onclick = () => { outing(); $('#b-out').blur(); };
  const toggleOrbit = () => { orbitMode = !orbitMode; $('#b-orbit').setAttribute('aria-pressed', orbitMode); };
  const toggleLines = () => { const p = engine.planets; p.lines = !p.lines; $('#b-lines').setAttribute('aria-pressed', p.lines); };
  $('#b-lines').onclick = toggleLines; $('#b-assist').onclick = toggleAssist; $('#b-orbit').onclick = toggleOrbit;
  $('#b-stop').onclick = () => ship.halt();
  $('#b-compass').onclick = () => drawer.open('compass'); $('#b-catalog').onclick = () => drawer.open('catalog');
  $('#b-help').onclick = () => $('#help').showModal();
  $('#h-close').onclick = () => $('#help').close();
  // ---- Tela de abertura ----
  const home = galaxyById('0.0.0.0.0');
  const canContinue = () => { $('#t-play').textContent = game.hasSave() ? 'Continuar' : 'Começar a explorar'; };
  canContinue();
  const askReset = (on) => { $('#t-reset').classList.toggle('sure', on); $('#t-reset').textContent = on ? 'Confirmar redefinição' : 'Redefinir Meu Progresso';
    $('#t-msg').textContent = on ? `Isso apaga ${game.owned.length === 1 ? 'sua única propriedade' : `suas ${game.owned.length} propriedades`} e devolve o saldo a ${money(START_BALANCE)}. Não dá para desfazer.` : ''; };
  $('#t-reset').onclick = () => {
    if (!game.hasProgress) { $('#t-msg').textContent = 'Nada a redefinir: seu caixa está intacto e você ainda não tem propriedades.'; return; }
    if (!$('#t-reset').classList.contains('sure')) return askReset(true);
    askReset(false); game.resetProgress(); canContinue(); $('#t-msg').textContent = `Progresso redefinido. Seu caixa voltou a ${money(START_BALANCE)}.`;
  };
  $('#t-reset').onblur = () => $('#t-reset').classList.contains('sure') && setTimeout(() => askReset(false), 200);
  ship.reanchor(home.pos);
  const depart = () => {
    playing = true; input.enable(true); document.body.classList.remove('title');
    if (!ship.load(game.data.ship, byId)) { ship.travel(home); act.select(home); if (narrow()) $('#dossier').hidden = true; }
  };
  $('#t-play').onclick = async () => {
    if (busy) return;
    if (game.data.ship && spot() !== prepared) { busy = true; loader.show(); try { await arrive(loader.stage(1)); } catch (e) { console.warn('Preparo do destino falhou.', e); if (mending) return; } finally { if (!mending) { busy = false; loader.hide(); engine.governor.rest(); } } }
    depart();
  };
  const cloud = game.connectCloud().then((r) => { if (r === 'loaded') { canContinue(); if (playing) ship.load(game.data.ship, byId); } });

  // ---- Configurações ----
  function fit() { // o tamanho escolhido, até onde a tela comporta, e os pontos em que os instrumentos se reorganizam
    const W = innerWidth, most = W >= 760 ? W / 760 : W / 330, c = document.body.classList; zoom = Hud.zoom = Math.max(0.8, Math.min(settings.data.ui / 100, most)); document.documentElement.style.setProperty('--ui', zoom.toFixed(3));
    for (const w of [1480, 1240, 940]) c.toggle(`w${w}`, W >= 760 && W / zoom <= w);
  }
  addEventListener('resize', fit);
  settings.on((s, keys) => {
    engine.tune(s, keys); fit(); document.documentElement.lang = s.lang; document.documentElement.style.setProperty('--glass', `${s.glass}%`); document.body.dataset.names = s.names; document.body.classList.toggle('no-arrival', !s.arrival);
    if (keys.includes('perf') || keys.includes('meter')) perf.toggle(s.perf, s.meter);
  });
  const menu = new SettingsMenu(settings, engine); $('#t-settings').onclick = $('#p-settings').onclick = () => menu.open();

  // ---- Pausa e volta ao menu inicial ----
  function pause() {
    if (!playing || held) return; persist(); held = true; input.enable(false); hovered = null; canvas.style.cursor = ''; document.body.classList.add('paused');
    $('#p-where').textContent = ship.trip ? 'A viagem continua de onde parou.' : $('#where').textContent; $('#pause').showModal();
  }
  function resume() { if (!held) return; held = false; document.body.classList.remove('paused'); if (playing) { input.enable(true); engine.governor.rest(); } }
  function toTitle() {
    const trip = ship.trip; if (trip) { trip.t = 1; ship.stepTrip(0); game.data.ship = ship.save(trip.g.body ? trip.g : null); game.saveLocal(); } // no meio de uma viagem, vale o destino
    playing = false; $('#pause').close(); resume(); input.enable(false); ship.out = ship.again = null; ship.halt(); ship.zoom = 1; ship.focus = null; act.select(null); if (drawer.mode) drawer.open(drawer.mode); inside = within = queued = hovered = near = null; $('#arrival').classList.remove('show');
    document.body.classList.add('title', 'veil'); canContinue(); $('#t-msg').textContent = ''; requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('veil'))); $('#t-play').focus({ preventScroll: true });
  }
  $('#b-menu').onclick = pause; $('#pause').addEventListener('close', resume); $('#p-play').onclick = () => $('#pause').close(); $('#p-help').onclick = () => $('#help').showModal(); $('#p-title').onclick = toTitle;

  // ---- Carregamento: shaders, mapas, a Via Láctea e o lugar onde a partida parou ----
  const loader = new Loader(), warm = new Warmup(engine); let busy = true, prepared = '';
  const spot = () => { const s = game.data.ship; return s ? JSON.stringify([s.anchor, s.at, s.off?.map((x) => +x.toPrecision(3))]) : ''; };
  async function arrive(report) {
    prepared = spot(); if (!ship.load(game.data.ship, byId)) return;
    const text = 'Abrindo o lugar onde você parou'; report(0, text); engine.frame(ship, 0.05, 0); await breathe();
    if (engine.inside > 0.001 && engine.first) await warm.galaxy(engine.first.g, describe(engine.first.g).name, (x, t) => report(x * 0.4, t));
    await warm.settle(ship, text, (x, t) => report(0.4 + x * 0.6, t));
  }
  async function prepare() { // tudo o que vem depois dos shaders
    const maps = loader.stage(0.1), milky = loader.stage(0.12), sky = loader.stage(0.1), last = loader.stage(0.18);
    await warm.maps(maps); await warm.galaxy(home, 'a Via Láctea', milky);
    sky(0, 'Procurando sua partida salva'); await Promise.race([cloud, new Promise((r) => setTimeout(r, 4000))]);
    if (game.data.ship) await arrive(last);
    poseTitle(0); await warm.settle(ship, 'Abrindo o universo observável', game.data.ship ? () => {} : sky);
  }
  async function load() {
    try { await warm.compile(loader.stage(0.5)); await prepare(); } catch (e) { if (engine.lost || mending) return; console.error('Parte do carregamento falhou; o jogo segue e compila o que faltar durante o voo.', e); }
    if (mending) return; // a queda do WebGL assumiu: ver mend
    busy = false; canContinue(); loader.hide(); engine.governor.rest(2); document.body.classList.add('ready');
  }

  // ---- Queda do WebGL ----
  // O navegador derruba o WebGL quando a placa demora demais, fica sem memória ou reinicia. A interface é HTML e continua viva, mas a imagem fica
  // em branco. Aqui o jogo salva, avisa, espera a placa voltar, refaz o que ela perdeu e continua do mesmo ponto.
  const LEVEL = { low: 'Baixo', mid: 'Médio', high: 'Alto' }; let falls = 0, mending = null, back = null, wake = null;
  canvas.addEventListener('webglcontextlost', () => {
    const tired = engine.governor.step < NATIVE || engine.timer.ms > 20 || busy || ++falls > 1; persist(); back = new Promise((r) => { wake = r; }); busy = true;
    mending ??= mend(tired).catch((e) => { console.error('A imagem não pôde ser recuperada.', e); loader.fail('Não foi possível recuperar a imagem. Seu progresso está salvo.'); }).finally(() => { mending = null; });
  });
  canvas.addEventListener('webglcontextrestored', () => wake?.());
  async function mend(tired) {
    await loading; busy = true; const easier = tired ? lighter(settings.data) : null;
    for (let tries = 0; ; tries++) {
      loader.show('A placa de vídeo reiniciou. Recuperando a imagem', playing);
      const ok = await Promise.race([back.then(() => true), new Promise((r) => setTimeout(r, 20000, false))]); if (!ok) return loader.fail('O navegador não devolveu a placa de vídeo. Seu progresso está salvo. Se recarregar não resolver, feche e abra o navegador.');
      try {
        if (easier && !tries) settings.set(PRESETS[easier]); engine.revive(); await warm.compile(loader.stage(playing ? 0.8 : 0.5));
        if (!playing) { await prepare(); break; }
        await warm.settle(ship, 'Recuperando o lugar onde você estava', loader.stage(0.2), 12000, time); break;
      } catch (e) { if (!engine.lost || tries > 1) throw e; } // caiu de novo no meio do conserto
    }
    busy = false; loader.hide(); engine.governor.rest(2); document.body.classList.add('ready'); const say = `A placa de vídeo não deu conta, e a qualidade gráfica passou para ${LEVEL[easier]}. Mude em Configurações.`; if (easier) { if (playing) hud.say(say); else $('#t-msg').textContent = say; }
  }

  // ---- Entrada na galáxia ----
  $('#where').onclick = () => { const s = engine.star, c = engine.nebulae.closest, w = engine.planets.closest, sys = engine.planets.system, core = inside && near && coreOf(inside); if (core && near.d < core.R * 3000) return act.select(core); if (sys && engine.host.d < sys.radius && !(s && s.d < s.R * 40)) return act.select(w && w.d < w.b.R * 2500 ? w.b : sys.star); if (inside && c && !(s && s.d < s.R * 2000) && act.distance(c) < c.R) return act.select(c); act.select(s && s.d < s.R * 2000 ? s.s : near && near.d < near.g.R * 1.3 ? near.g : null); };
  function crossing(now) { // com folga entre entrar e sair, para o letreiro não piscar na borda
    const r = near ? near.d / near.g.R : Infinity;
    if (inside && (near?.g !== inside || r > 1.08)) inside = null;
    if (!inside && r < 0.95) {
      inside = near.g; const d = describe(inside); shownAt = now;
      arrival.show(d.name, `${num(d.starCount, 0)} ${d.starCount === 1 ? 'estrela' : 'estrelas'}`);
    }
  }

  let within = null, shownAt = -1e4, queued = null;
  function arriving(now) { // entrada em um sistema estelar: o mesmo letreiro, depois do da galáxia se os dois coincidirem
    const sys = engine.planets.system, r = sys ? engine.host.d / sys.radius : Infinity;
    if (within && (sys !== within || r > 1.15)) { within = null; queued = null; }
    if (!within && r < 1) within = queued = sys;
    if (queued && now - shownAt > 4800) { arrival.show(queued.name, systemCount(queued)); shownAt = now; queued = null; }
  }

  // ---- Laço principal ----
  function persist() {  if (playing && !ship.trip) { game.data.ship = ship.save(engine.planets.closest?.b); game.saveLocal(); } }
  setInterval(persist, 5000); addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); else engine.governor.rest(); });
  let last = performance.now(), time = 0, due = 0;
  function poseTitle(dt) { // a Via Láctea gira atrás do título
    title += dt * 0.05;
    const q = new THREE.Quaternion(...home.quat), n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const p = new THREE.Vector3(Math.cos(title), Math.sin(title), 0.62).normalize().applyQuaternion(q), d = home.R * (narrow() ? 3 : 1.75);
    ship.reanchor(home.pos); ship.off = [p.x * d, p.y * d, p.z * d];
    ship.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(p, new THREE.Vector3(), n));
    if (narrow()) ship.rotate(0, 0.3, 0); else ship.rotate(0.3, 0, 0);
  }
  function frame(now) {
    if (busy) { last = now; if (!api.paused) requestAnimationFrame(frame); return; } // o carregamento está usando a nave e a placa
    if (settings.data.fps && !api.paused) { const every = 1000 / settings.data.fps; if (now < due - 1) { requestAnimationFrame(frame); return; } due = Math.max(due + every, now); } // limite de quadros do jogador
    const began = performance.now(), gap = now - last, dt = Math.min(0.1, gap / 1000); engine.adapt(gap / 1000); last = now; if (!held) time += dt;
    if (!playing) poseTitle(dt); else if (held) { ship.motion.set(0, 0, 0); ship.realSpeed = 0; } else { // em pausa, a nave e os mundos param, e a imagem segue viva para mostrar as configurações
      const rel = selected && ship.vectorTo(selected);
      ship.update(dt, input.read(), near, rel && { [selected.star || selected.neb || selected.body ? 's' : 'g']: selected, rel, d: len(rel) }, engine.star, engine.planets.closest, engine.planets.terrain);
    }
    engine.goal = playing && selected && !selected.star && !selected.neb && !selected.body && !selected.central ? selected : null;
    near = engine.frame(ship, dt, time, playing && (selected?.star || selected?.neb || selected?.body) ? selected : null);
    if (playing && !held) {
      crossing(now); arriving(now);
      hud.frame({ ship, planets: engine.planets, cam: engine.camera, near, inside, halo: !inside && engine.outer > 0.3 && engine.star ? near?.g : null, star: engine.sight, cloud: engine.nebulae.closest, core: inside && near && near.d < inside.R * CORE_NEAR ? coreOf(inside) : null, shown: engine.stars.shown, selected, hovered, ownedList: owned, w: engine.w, h: engine.h, now, dt });
      if (selected) dossier.live(act.distance(selected));
    }
    drawer.tick(); perf.frame(now, gap, performance.now() - began);
    if (!api.paused) requestAnimationFrame(frame);
  }
  const api = window.__game = { engine, ship, game, settings, act, galaxyById, byId, describe, describeStar, frame, paused: false, get inside() { return inside; }, get busy() { return busy; } };
  const loading = load(); requestAnimationFrame(frame);
}

try { start(); } catch (e) {
  console.error(e);
  document.body.classList.remove('loading'); $('#t-play').hidden = true;
  $('#t-note').textContent = 'Este navegador não conseguiu iniciar o WebGL 2. Ative a aceleração de hardware ou tente outro navegador.';
}
