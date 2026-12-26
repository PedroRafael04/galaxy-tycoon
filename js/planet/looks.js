// Aparência dos corpos: paletas e parâmetros para os shaders de js/render/glsl-planet.js. Sem Three.js, para poder ser testada.
//
// Sólidos. pal: 5 cores do ponto mais baixo ao mais alto · crater, ray, crack, ridge, dune, volc, lava: intensidades · freq: escala do relevo
//   ice: seno da latitude em que começam as calotas (2 = nenhuma) · two: hemisférios de cores diferentes · marks: feições próprias
// Gasosos. pal: 5 cores das faixas · bands: número de faixas · turb: turbulência · contrast · storms: [lat, lon, raio, cor, giro]
import { makeRng, hash } from '../core/rng.js';
import { clamp, isGas } from './physics.js';
import { DESERT_TONES, GAS_TONES, HAZE_TONES, ICE_TONES, SEA_TONES } from './tones.js';

const mark = (lat, lon, r, type, col, k = 1) => ({ lat, lon, r, type, col, k }); // type: 0 mancha, 1 cratera, 2 listras, 3 coroa de cristas, 4 cratera com raios
const ice = (pal, o = {}) => ({ pal, crater: 0.85, freq: 1.8, relief: 0.7, spec: 0.12, ...o }), rock = (pal, o = {}) => ({ pal, crater: 0.6, freq: 1.6, relief: 1, ...o });

export const LOOKS = {
  mercury: rock(['#4d4843', '#6e665e', '#8a8178', '#a0968b', '#c9c0b4'], { crater: 1, ray: 0.55, relief: 1.05, marks: [mark(31, 162, 0.32, 0, '#a5957f', 0.35), mark(-11, -31, 0.05, 4, '#e8e0d2', 1), mark(-20, 125, 0.04, 4, '#e8e0d2', 0.8)] }),
  venus: rock(['#5a3a20', '#7a5230', '#94683c', '#ab7e4b', '#c9a067'], { crater: 0.06, ridge: 0.6, clouds: { cover: 1, col: '#ead9ab', dark: '#cda868', style: 1, height: 0.011 } }),
  earth: rock(['#1c3b24', '#40522a', '#7c6b43', '#8d7a5b', '#f2f4f6'], { map: 'earth.jpg', gain: 1.5, extra: 'earth-extra.jpg', crater: 0, sea: 0, seaCol: '#0b2a4f', shelf: '#1c5a78', clouds: { cover: 0.5, col: '#ffffff', style: 0, height: 0.0022 } }),
  moon: rock(['#4b4a48', '#666462', '#84817d', '#9d9a95', '#c6c3bd'], { map: 'moon.jpg', gain: 0.9, crater: 0.5, relief: 0.7, tint: '#efe9df' }),
  mars: rock(['#5b3420', '#8a4d2b', '#b3683a', '#c98552', '#ead0b0'], { map: 'mars.jpg', tint: '#f2d3bd', crater: 0.35, dune: 0.2, relief: 0.85, clouds: { cover: 0.12, col: '#f3e6da', style: 0, height: 0.004 } }),
  phobos: { pal: ['#3d3833', '#5b544c', '#6f675e', '#7f766b', '#978c7f'], rough: 0.5, marks: [mark(1, -49, 0.42, 1)] }, deimos: { pal: ['#5b5246', '#776c5d', '#8a7e6d', '#988b79', '#aa9c89'], rough: 0.2 },
  io: { ...rock(['#8a7a2c', '#c9b244', '#e3d071', '#efe6a8', '#c65a24'], { map: 'io.jpg', soft: 0.55, tint: '#f0e6b8', crater: 0, volc: 0.25, relief: 0.3 }) },
  europa: ice(['#8a6d55', '#b59e86', '#d6cbbb', '#e8e2d8', '#f5f2ec'], { map: 'europa.jpg', tint: '#ecdcc4', deep: '#8a5a3c', crater: 0, crack: 0.55, relief: 0.35, spec: 0.3 }),
  ganymede: ice(['#4a4038', '#6d6155', '#8c8072', '#a99d8e', '#d6cdc0'], { map: 'ganymede.jpg', tint: '#bfae9b', gain: 0.85, crater: 0.4, relief: 0.6 }),
  callisto: ice(['#2f2822', '#463c33', '#5a4e43', '#75685a', '#cfc6b8'], { crater: 1, ray: 0.9, relief: 0.7, marks: [mark(15, -56, 0.3, 3, '#a8998a', 0.8), mark(30, -140, 0.16, 3, '#9c8d7e', 0.7)] }),
  mimas: ice(['#8d8d8c', '#a9a9a8', '#bebdbb', '#cfcecb', '#e6e5e2'], { crater: 1.1, relief: 1.3, marks: [mark(0, -104, 0.34, 1, '#b8b7b4')] }),
  enceladus: ice(['#c3d5dd', '#dbe6ea', '#e9eff1', '#f3f6f7', '#ffffff'], { crater: 0.3, crack: 0.4, relief: 0.5, spec: 0.35, marks: [mark(-86, 0, 0.42, 2, '#5fa9c4')] }),
  tethys: ice(['#a5a3a0', '#bab8b4', '#cccac5', '#dbd9d4', '#efeeea'], { crater: 1, marks: [mark(33, -129, 0.38, 1, '#c6c4bf')] }), dione: ice(['#8d8a86', '#a9a6a1', '#c2bfb9', '#d6d3cd', '#f4f2ee'], { crater: 0.9, crack: 0.28, two: 0.35, twoCol: '#827c74', crackCol: '#ffffff' }),
  rhea: ice(['#8f8c87', '#a7a49e', '#bcb9b3', '#cfccc6', '#ebe9e4'], { crater: 1.1, ray: 0.35 }), iapetus: ice(['#a59f94', '#bdb7ab', '#d3cdc1', '#e3ded3', '#f4f1e9'], { crater: 1.1, two: 1, twoCol: '#2a1d14', belt: 1 }),
  titan: ice(['#3c2c1a', '#6b5230', '#8a6d40', '#a88a55', '#c4a670'], { crater: 0.05, dune: 0.6, sea: -0.32, seaCol: '#1b120a', shelf: '#2f2212', clouds: { cover: 1, col: '#d99a45', dark: '#c98a3a', style: 2, height: 0.02 } }),
  hyperion: null, miranda: ice(['#6f7072', '#8a8b8d', '#a0a1a3', '#b6b7b8', '#d2d3d4'], { crater: 0.9, relief: 1.2, marks: [mark(-65, 0, 0.34, 3, '#7b7c7e', 1), mark(-25, 105, 0.42, 3, '#828385', 1), mark(-25, -105, 0.4, 3, '#808183', 1)] }),
  ariel: ice(['#7f7b77', '#9a9691', '#b0aca7', '#c3c0bb', '#e2e0dc'], { crater: 0.7, crack: 0.35, ray: 0.4 }), umbriel: ice(['#3c3c3e', '#4b4b4d', '#59595b', '#67676a', '#8f8f92'], { crater: 1, marks: [mark(-8, 86, 0.09, 1, '#c8c8ca')] }),
  titania: ice(['#746961', '#8c8078', '#a1958c', '#b3a79e', '#d5cbc2'], { crater: 0.8, crack: 0.25, ray: 0.3 }), oberon: ice(['#665a53', '#7d706a', '#92847d', '#a4968f', '#cfc3bb'], { crater: 1, ray: 0.45, marks: [mark(-46, 45, 0.12, 4, '#d8ccc4')] }),
  triton: ice(['#8c7f7c', '#b3a29b', '#cdbab0', '#dccdc4', '#eee6e0'], { crater: 0.12, crack: 0.22, dune: 0.4, relief: 0.4, spec: 0.25, two: 0.4, twoCol: '#8fa09b', marks: [mark(-75, 0, 1.0, 0, '#f1dcd3', 0.75)] }),
  pluto: ice(['#4a2c1d', '#8d6748', '#bda084', '#d9c6ae', '#f0e6d6'], { crater: 0.5, relief: 0.8, marks: [mark(22, 172, 0.42, 0, '#f3e8d6', 1), mark(16, -164, 0.34, 0, '#efe2cd', 0.9), mark(-8, 178, 0.28, 0, '#f1e4d0', 0.95), mark(-8, 112, 0.5, 0, '#3d1f12', 0.9), mark(-10, 70, 0.4, 0, '#43261a', 0.8), mark(-6, -70, 0.42, 0, '#4a2b1c', 0.8), mark(88, 0, 0.5, 0, '#d9b489', 0.5)] }),
  charon: ice(['#6b6866', '#7f7c79', '#918d8a', '#a29e9b', '#bdb9b6'], { crater: 0.8, crack: 0.3, marks: [mark(88, 0, 0.42, 0, '#6b3f2c', 0.85)] }),
  phoebe: { pal: ['#2f2b28', '#433e3a', '#544e49', '#665f59', '#a39a91'], rough: 0.35, crater: 1 },
  ceres: rock(['#3b3a39', '#4c4a48', '#5b5957', '#6b6866', '#8b8784'], { crater: 1, relief: 0.8, marks: [mark(20, -121, 0.035, 0, '#ffffff', 1), mark(19.6, -117, 0.02, 0, '#f5f5ff', 0.9), mark(-10, -44, 0.05, 1, '#77736f')] }),
  eris: ice(['#c9c8c5', '#d9d8d5', '#e5e4e1', '#efeeec', '#ffffff'], { crater: 0.4, relief: 0.5, spec: 0.25 }), haumea: { pal: ['#b9bec4', '#d0d4d9', '#e2e5e8', '#eff1f3', '#ffffff'], rough: 0.05, crater: 0.3, marks: [mark(0, 60, 0.6, 0, '#8d4a3b', 0.8)] },
  makemake: ice(['#8a4a30', '#b56a45', '#cd8a62', '#dcab88', '#f0d9c4'], { crater: 0.4, relief: 0.5 }), tholin: ice(['#4d2016', '#6f3020', '#8b4229', '#a35a3b', '#c98d6b'], { crater: 0.8, relief: 0.7 }),
  greyice: ice(['#77787a', '#8f9092', '#a5a6a7', '#b8b9ba', '#d8d9da'], { crater: 0.9 }), darkice: ice(['#2a2b2d', '#3b3c3e', '#4c4d4f', '#5f6062', '#8c8d8f'], { crater: 0.9 }),
  vesta: { pal: ['#6a645d', '#8c857b', '#a39b90', '#b8b0a4', '#d6cfc4'], rough: 0.08, crater: 0.9, marks: [mark(-75, -60, 0.95, 1, '#a89f93')] },
  stonyrock: { pal: ['#5e4c3c', '#7d6750', '#947c62', '#a89076', '#c4ad93'], rough: 0.6 }, greyrock: { pal: ['#55534f', '#6f6d68', '#84817b', '#96938d', '#b4b0a9'], rough: 0.5 }, carbonrock: { pal: ['#2b2927', '#3c3936', '#4a4643', '#595450', '#75706a'], rough: 0.35 },
  coalrock: { pal: ['#1a1a1b', '#262627', '#303032', '#3d3d3f', '#5c5c5e'], rough: 0.7, boulder: 0.5 }, metalrock: { pal: ['#54504b', '#726c64', '#8a8379', '#a0988c', '#c9c0b1'], rough: 0.45, spec: 0.5 }, palerock: { pal: ['#8b857c', '#a69f95', '#bbb4a9', '#ccc5ba', '#e6e0d6'], rough: 0.4 },
  rubble: { pal: ['#6e5f4d', '#8a7861', '#9f8c73', '#b19e85', '#cdbba2'], rough: 0.8, boulder: 1, crater: 0.15 }, bluerock: { pal: ['#33383f', '#444b54', '#535c67', '#646e7a', '#8792a0'], rough: 0.5 }, redrock: { pal: ['#3d2017', '#5a3023', '#714030', '#87523f', '#a97760'], rough: 0.6 }, arrokoth: { pal: ['#55261b', '#743a29', '#8c4c37', '#a0614a', '#c79a82'], rough: 0.25, crater: 0.4 },
  icerock: { pal: ['#8e8c89', '#a9a7a3', '#bfbdb8', '#d0cec9', '#ebe9e5'], rough: 0.4 }, darkrock: { pal: ['#2b2927', '#3a3835', '#494643', '#595652', '#77736e'], rough: 0.5 }, captured: { pal: ['#322b26', '#463d36', '#574c44', '#685c52', '#85776b'], rough: 0.7 },
  sponge: { pal: ['#4b3a2d', '#8b7763', '#a7927c', '#bba892', '#d6c6b2'], rough: 0.7, crater: 1.6 }, raviolo: { pal: ['#a9a6a0', '#bcb9b3', '#cbc8c2', '#d8d5cf', '#ebe9e4'], rough: 0.05, crater: 0.1, ravioli: 1 }, bilobe: { pal: ['#8e8c89', '#a9a7a3', '#bfbdb8', '#d0cec9', '#ebe9e5'], rough: 0.4, bilobe: 0.6 }, comet: { pal: ['#151413', '#211f1d', '#2c2926', '#393531', '#5b554f'], rough: 0.9, boulder: 0.4, crater: 0.5 },
  jupiter: { map: 'jupiter.jpg', tint: '#efe3d6', wash: 0.42, pal: ['#8b5a3a', '#b98a63', '#e3cfb2', '#f3e9d8', '#a86f4c'], bands: 13, turb: 0.8, contrast: 1, storms: [[-22, -60, 0.17, '#c4633f', 1], [-33, 20, 0.05, '#f4ece0', 1], [-33, 50, 0.045, '#f4ece0', 1], [-33, 85, 0.05, '#f4ece0', 1]] },
  saturn: { pal: ['#b99a68', '#d3b98a', '#e6d2a6', '#f0e3c3', '#c4a876'], bands: 18, turb: 0.22, contrast: 0.42, hex: 1, storms: [[74, 60, 0.03, '#f4ead2', 1]] },
  uranus: { pal: ['#9fd3dc', '#aadbe2', '#b6e2e7', '#c2e9eb', '#d5f1f0'], bands: 6, turb: 0.05, contrast: 0.22, polar: 0.5 },
  neptune: { pal: ['#3f6fc4', '#5080cf', '#6393da', '#7ea9e2', '#a9c8ee'], bands: 9, turb: 0.4, contrast: 0.5, storms: [[-22, 30, 0.13, '#33539b', 1], [-34, 40, 0.05, '#eef4ff', 0.4], [28, -70, 0.06, '#31508f', 1]], wisps: 0.3 },
};
LOOKS.hyperion = LOOKS.sponge;

// ---- Sorteadas ----
const ROCKS = [['#3f3a36', '#5d5650', '#79716a', '#948b82', '#bcb3a9'], ['#4a3527', '#6d4f3a', '#8d6a4f', '#a98567', '#cfae90'], ['#3a3d42', '#565b62', '#70767e', '#8b9199', '#b5bac0'], ['#4e3a35', '#74544c', '#94706a', '#ae8c84', '#d2b6ae'], ['#4b4a35', '#6b6a4d', '#888765', '#a4a37f', '#c9c8a8'], ['#5b4f41', '#7e6f5b', '#9d8d76', '#b8a98f', '#ddd0b8'], ['#2c2f33', '#40454a', '#565c62', '#6e757c', '#98a0a8'], ['#33402f', '#4b5c43', '#66795b', '#849677', '#aebba0'], ['#3d3447', '#574c64', '#736781', '#9185a0', '#bcb2c8'], ['#5c2f1e', '#7f4630', '#a06346', '#bd8363', '#dcb096']];
const DESERTS = [['#6d3c22', '#a3623a', '#c98a56', '#deab78', '#f1d3a6'], ['#7a5a32', '#a88350', '#caa66f', '#e0c493', '#f3e2bd'], ['#5e2f28', '#8d4a3d', '#b06a57', '#cc8f7a', '#e9c0ab'], ['#6b6034', '#978a50', '#b9ad70', '#d2c891', '#ece5bd'], ['#4a3a4a', '#735a6e', '#977b8e', '#b79cab', '#dcc8d0'], ['#5a4a3a', '#7f7465', '#9fa08c', '#bcc0a6', '#e0e2c8']];
const ICES = [['#8ba3b3', '#a9bfcc', '#c4d6df', '#dbe7ec', '#f6fafb'], ['#8e8f96', '#abacb2', '#c5c6ca', '#dadbde', '#f3f3f5'], ['#a38a77', '#bda894', '#d3c3b1', '#e4d8ca', '#f6f0e8'], ['#7a5a4c', '#a08070', '#c0a596', '#d9c6ba', '#f1e7df'], ['#6f8f95', '#92b0b3', '#b2cbcb', '#d0e1df', '#eff7f5'], ['#97808f', '#b39ead', '#cbbcc7', '#dfd5dc', '#f5eff3']];
const LAND = [['#c8b27a', '#8f8a4e', '#7b6a44', '#7f6c56', '#a99c8c'], ['#d1a873', '#a8794c', '#8d5f41', '#7c5847', '#a48d7f'], ['#bfb79a', '#8d8a70', '#747062', '#6b655c', '#9a948b'], ['#c9927a', '#a0654f', '#7f4d42', '#6e4841', '#9c8079']];
const PLANTS = { M: ['#2b1a2e', '#3a2038', '#2a2621', '#4b2430'], K: ['#4a3b1c', '#3d4a20', '#5a3a22'], G: ['#24441f', '#2f5226', '#3c5a2a', '#1f4a33'], F: ['#1f4f49', '#2b5a5e', '#2c4a63'], A: ['#23566b', '#3c5f7a', '#5a6a8a'] };
const SEAS = [['#0a2745', '#1a5a78'], ['#0b3040', '#1f6f78'], ['#101f45', '#2b4f86'], ['#0c3a35', '#2b8070'], ['#1a2440', '#4a5a8c'], ['#24304a', '#5b7a8c']];
const COLD_GAS = [['#8a5b3c', '#b98c66', '#e2ceb0', '#f2e8d6', '#a36c48'], ['#a88c60', '#cbb184', '#e3d0a6', '#f1e6c9', '#b89a68'], ['#6b4a45', '#9c7168', '#c9a79b', '#e8d5cb', '#83544c'], ['#7a7f86', '#a3a9ae', '#cdd2d4', '#ecefef', '#8c8f92'], ['#9a6a34', '#c9944f', '#e6c27c', '#f6e6bd', '#7d4c26'], ['#5d4a66', '#8b7391', '#bda9bd', '#e4d8e2', '#6e4f6d'], ['#6a6a3a', '#98975a', '#c7c58e', '#eae8c6', '#7c7440']];
const WATER_GAS = [['#a9b7c2', '#c8d3da', '#e2e9ec', '#f6f9fa', '#8fa6b8'], ['#c0b7a4', '#d9d2c3', '#ebe7dd', '#faf8f3', '#a79a83'], ['#8fb0bd', '#b5cdd5', '#d9e7ea', '#f5fafb', '#6f96a8']];
const CLEAR_GAS = [['#1f3f86', '#2f58a8', '#4a78c4', '#79a0db', '#183069'], ['#23527d', '#3a739e', '#5f98bd', '#93c0d8', '#1a3e63'], ['#3b3f8e', '#5558ad', '#7a7cc8', '#a5a6de', '#2c2f70'], ['#1e5f6d', '#33808c', '#5ba3a9', '#93c7c8', '#174a57']];
const HOT_GAS = [['#2a1d1c', '#3f2a27', '#5b3d35', '#7a5548', '#1c1314'], ['#1f2130', '#313449', '#484d66', '#656b85', '#15161f'], ['#33241a', '#513826', '#735139', '#976f51', '#22170f'], ['#2b1a2a', '#452b41', '#61405b', '#825c78', '#1c101b']];
const ULTRA_GAS = [['#3a1410', '#6b2416', '#a23e1c', '#d8692e', '#22100f'], ['#40202a', '#74323a', '#b1504a', '#e88560', '#281318'], ['#332012', '#69401d', '#a86a2c', '#e6a24c', '#1f130b']];
const ICE_GAS = [['#3f6fc0', '#5585cd', '#6f9dd8', '#94b9e4', '#335ca8'], ['#7fbfcb', '#93cdd6', '#a9dae0', '#c4e8ea', '#6cabb9'], ['#4b8f94', '#64a7a9', '#83bfbe', '#abd7d3', '#3c777d'], ['#6c74bd', '#838bca', '#9ea5d7', '#bfc4e6', '#595fa6'], ['#8aa39a', '#a2b8ae', '#bccdc4', '#d8e4dd', '#748d84'], ['#2f4f8f', '#4167a8', '#5c82bd', '#84a4d2', '#253f76']];
const HAZE_GAS = [['#8f9aa8', '#a5afbb', '#bbc4cd', '#d3dade', '#7c8796'], ['#b59f8c', '#c6b3a1', '#d6c7b8', '#e7dcd0', '#a08a77'], ['#a98a9d', '#bba0b0', '#cdb8c5', '#e1d2da', '#947488'], ['#6fa0a8', '#89b3ba', '#a6c7cc', '#c7dde0', '#5b8a93'], ['#b7ab7c', '#c8bd93', '#d8cfad', '#e8e2ca', '#a29668'], ['#7f8fc0', '#97a5ce', '#b1bcdb', '#ced6ea', '#6a79ab']];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const shift = (pal, rng, k = 14) => { const d = [rng.gauss() * k * 0.5, rng.gauss() * k * 0.4, rng.gauss() * k * 0.5], l = rng.gauss() * k * 0.5; return pal.map((c) => '#' + hex(c).map((x, i) => Math.round(clamp(x + d[i] + l, 4, 255)).toString(16).padStart(2, '0')).join('')); };

/** Escolhe uma cor com causa conhecida. Mundos reais ficam com as cores clássicas; os sorteados podem ter as exóticas. */
const toneOf = (b, rng, plain, tones, share) => { const odd = rng(), t = rng.pick(tones); return b.real || odd > share ? { pal: rng.pick(plain) } : { pal: t[2], name: t[0], why: t[1] }; };
/** Aparência completa de um corpo. Reais com aparência própria usam LOOKS; os demais são sorteados pela classe, sempre iguais. */
export function lookOf(b) {
  const rng = makeRng(hash(b.seed, 0x100c)), base = b.look && LOOKS[b.look]; let o;
  if (b.gas ?? isGas(b.cls)) {
    if (base) return { mode: 'gas', turb: 0.4, contrast: 0.6, storms: [], glow: 0, ...base };
    const T = b.Teq ?? b.T, plain = { ammonia: COLD_GAS, water: WATER_GAS, clear: CLEAR_GAS, alkali: HOT_GAS, silicate: ULTRA_GAS, icegiant: ICE_GAS, neptunian: T > 500 ? CLEAR_GAS : HAZE_GAS, subneptune: HAZE_GAS, puffy: T > 900 ? HOT_GAS : HAZE_GAS }[b.cls], tone = b.pal ? { pal: b.pal } : toneOf(b, rng, plain, GAS_TONES[b.cls], 0.62), pal = shift(tone.pal, rng);
    const small = b.cls === 'subneptune' || b.cls === 'puffy', calm = small ? 0.4 : b.cls === 'icegiant' || b.cls === 'neptunian' ? 0.62 : 1, style = b.real ? 0 : rng(), grand = style > 0.86, storms = [], n = Math.round(rng.range(0, 7) * calm) + (grand ? 1 : 0);
    for (let i = 0; i < n; i++) storms.push([rng.range(12, 62) * (rng() < 0.5 ? -1 : 1), rng.range(-180, 180), i ? rng.range(0.03, 0.09) : grand ? rng.range(0.2, 0.34) : rng.range(0.06, 0.2), rng() < 0.6 ? rng.pick(pal) : rng.pick(['#f6f1ea', '#c4633f', '#33333f']), rng.range(0.5, 1.2)]);
    let bands = Math.round((b.hours > 40 ? rng.range(3, 6) : rng.range(6, 17)) * (0.7 + 0.3 * calm)), turb = rng.range(0.25, 1) * calm, contrast = rng.range(0.55, 1.1) * (small ? 0.5 : calm < 1 ? 0.68 : 1), swirl = 0, grad = rng() < 0.35 ? rng.range(0.25, 0.8) : 0;
    if (style > 0.12 && style < 0.32) { swirl = rng.range(0.55, 1); bands = Math.round(rng.range(3, 6)); turb = Math.max(turb, 0.6); contrast *= 1.15; } // mármore: ventos fortes demais para formar faixas
    else if (style > 0.32 && style < 0.46) { bands = Math.round(rng.range(22, 34)); turb *= 0.25; contrast *= 0.85; } // faixas finas de um planeta que gira depressa
    const aurora = !b.real && b.M > 40 && T < 900 && rng() < 0.45 ? rng.pick(['#4dffa6', '#6fd0ff', '#d06bff', '#ff6fb0']) : null;
    return { mode: 'gas', pal, tone, bands, turb, contrast, swirl, grad, storms, wisps: b.cls === 'icegiant' || b.cls === 'clear' || b.cls === 'neptunian' ? rng.range(0, 0.9) : 0, hex: rng() < 0.12 ? 1 : 0, polar: rng() < 0.3 ? 0.4 : 0, glow: clamp((T - 1100) / 1500), aurora, day: b.locked ? clamp((T - 700) / 900) : 0, wash: 0 };
  }
  if (base) return { mode: b.round === false || base.rough != null ? 'rock' : 'solid', ...defaults(rng), ...base };
  if (b.round === false) { const s = b.bulk === 'ice' ? rng.pick(['icerock', 'greyrock', 'redrock', 'darkrock']) : b.bulk === 'ferria' ? 'metalrock' : rng.pick(['stonyrock', 'greyrock', 'carbonrock', 'coalrock', 'captured', 'bluerock', 'redrock']); return { mode: 'rock', ...defaults(rng), ...LOOKS[s], pal: shift(LOOKS[s].pal, rng, 10), rough: rng.range(0.2, 0.9), boulder: rng() < 0.4 ? rng() : 0 }; }
  const r = (a, c) => rng.range(a, c), marks = () => { const l = []; for (let i = 0, n = rng.int(0, 3); i < n; i++) l.push(mark(r(-70, 70), r(-180, 180), r(0.05, 0.36), 1, null, 1)); return l; };
  const sand = () => toneOf(b, rng, DESERTS, DESERT_TONES, 0.5), frost = () => toneOf(b, rng, ICES, ICE_TONES, 0.5), veil = () => { const t = b.real ? [null, null, '#a9dbe0', '#3f8f9c'] : rng.pick(HAZE_TONES); return { tone: { name: t[0], why: t[1] }, col: shift([t[2]], rng, 8)[0], dark: shift([t[3]], rng, 8)[0] }; }; let t;
  switch (b.cls) {
    case 'molten': o = { pal: shift(['#0e0b0a', '#1b1311', '#2b1d18', '#43291f', '#6a3d2a'], rng, 5), lava: 1, crater: 0, ridge: 0.5, freq: r(1.2, 2.2), hot: 0, glowCol: b.T > 1700 ? '#ff7d22' : '#ff5a12', spec: 0.2, clouds: magmaSky(r, rng) }; break;
    case 'hadean': o = rock(shift(rng.pick([['#1b1817', '#2b2624', '#3f3835', '#57504b', '#7d756f'], ['#241714', '#3b2620', '#54382f', '#6f5044', '#987768'], ['#17191c', '#272b30', '#3a4047', '#515a62', '#7a858e']]), rng, 6), { crater: r(0.8, 1.2), ray: r(0.1, 0.6), ridge: r(0.4, 0.9), lava: b.M > 0.2 ? r(0.25, 0.6) : 0, marks: marks() }); break;
    case 'hycean': t = veil(); o = { tone: t.tone, pal: ICES[0], sea: 1, seaCol: '#0f4a5a', shelf: '#2f8f94', clouds: { cover: 1, col: t.col, dark: t.dark, style: 1, height: 0.025 } }; break;
    case 'lava': o = { pal: shift(rng.pick([['#120d0c', '#1f1614', '#2e211d', '#43312a', '#5e473d'], ['#0f1012', '#1a1c1f', '#282b2f', '#3b3f44', '#565b61']]), rng, 6), lava: clamp((b.T - 850) / 1500, 0.25, 1), crater: 0.15, ridge: 0.7, freq: r(1.4, 2.8), hot: b.locked ? 1 : 0, glowCol: b.T > 2300 ? '#ffb861' : b.T > 1700 ? '#ff7d22' : '#ff5a12' }; if (b.P > 5) Object.assign(o, { lava: 1, hot: 0, crater: 0, clouds: magmaSky(r, rng) }); break;
    case 'mercurial': o = rock(shift(rng.pick(ROCKS), rng, 7), { crater: r(0.7, 1.1), ray: r(0.1, 0.7), marks: marks() }); break;
    case 'selena': o = rock(shift(rng.pick(ROCKS), rng, 7), { crater: r(0.6, 1.1), ray: r(0, 0.5), mare: r(0, 0.9), marks: marks() }); break;
    case 'iron': o = rock(shift(rng.pick([['#33302e', '#4f4a46', '#6b645e', '#8a8279', '#b5aca0'], ['#40251c', '#63392a', '#80503c', '#9b6b55', '#c09a86']]), rng), { crater: r(0.6, 1), spec: 0.4, ridge: 0.3, marks: marks() }); break;
    case 'carbon': o = rock(shift(['#0d0d0f', '#17171a', '#232327', '#33333a', '#5a5a66'], rng, 6), { crater: r(0.3, 0.9), spec: 0.5, ridge: r(0.2, 0.8), marks: marks() }); break;
    case 'venus': o = rock(rng.pick(DESERTS), { crater: 0.05, ridge: 0.6, clouds: { cover: 1, col: shift([rng.pick(['#ead9ab', '#e8c98a', '#e6e0d2', '#dcb98f', '#d9d3a8', '#e3c4b0'])], rng)[0], dark: rng.pick(['#cda868', '#b98a55', '#a99b7c', '#b77f5c']), style: 1, height: 0.011 } }); break;
    case 'steam': o = { pal: ICES[0], sea: 1, seaCol: '#33505f', shelf: '#4a6a78', clouds: { cover: 1, col: shift(['#e6edf0'], rng)[0], dark: rng.pick(['#a9bcc6', '#b7b0a4', '#94aab8']), style: 1, height: 0.02 } }; break;
    case 'mars': t = sand(); o = rock(shift(t.pal, rng), { tone: t, crater: r(0.3, 0.8), dune: r(0, 0.6), ice: r(0.78, 0.97), ridge: r(0.1, 0.5), marks: marks(), clouds: { cover: r(0, 0.2), col: '#f0e8de', style: 0, height: 0.004 } }); break;
    case 'desert': t = sand(); o = rock(shift(t.pal, rng), { tone: t, two: !b.real && rng() < 0.18 ? r(0.4, 0.9) : 0, twoCol: rng.pick(DESERTS)[1], crater: r(0.05, 0.4), dune: r(0.3, 1), ridge: r(0.2, 0.8), ice: b.T < 270 ? r(0.88, 0.97) : 2, clouds: { cover: r(0.05, 0.35), col: '#f4ead9', style: 0, height: 0.004 } }); break;
    case 'terra': case 'ocean': { const exotic = b.bio0 && !b.real && rng() < (b.cls === 'ocean' ? 0.6 : 0.3) ? rng.pick(SEA_TONES) : null, s = exotic ? exotic[2] : rng.pick(SEAS), k = b.sun ?? b.star?.s, t = k ? k.T : 5700, p = PLANTS[t < 3900 ? 'M' : t < 5200 ? 'K' : t < 6100 ? 'G' : t < 7400 ? 'F' : 'A'];
      o = rock(shift(rng.pick(LAND), rng, 10), { crater: 0.03, tone: exotic && { name: exotic[0], why: exotic[1] }, ridge: r(0.4, 0.9), freq: b.water > 0.85 ? r(2.4, 4) : r(0.9, 2.4), bloom: b.cls === 'ocean' ? r(0.3, 1) : exotic ? 0.6 : r(0, 0.3), sea: b.cls === 'ocean' ? 1 : seaLevel(b.water), seaCol: shift([s[0]], rng, 8)[0], shelf: shift([s[1]], rng, 8)[0], veg: b.bio0 === 2 ? r(0.6, 1) : b.bio === 2 ? makeRng(hash(b.seed, 0x7e9)).range(0.7, 1) : 0, vegCol: shift([rng.pick(p)], rng, 8)[0], ice: iceLine(b.T), clouds: { cover: b.cls === 'ocean' ? r(0.25, 0.7) : r(0.3, 0.6), col: b.real ? '#ffffff' : rng.pick(['#ffffff', '#ffffff', '#fff4e6', '#f3efff']), style: 0, height: 0.003 } }); break; }
    case 'snowball': t = frost(); o = ice(shift(t.pal, rng, 8), { tone: t, crater: r(0.1, 0.4), ridge: r(0.3, 0.7), crack: r(0.1, 0.6), sea: rng() < 0.4 ? -0.35 : -2, seaCol: '#16303f', shelf: '#54788a', clouds: { cover: r(0.15, 0.5), col: '#ffffff', style: 0, height: 0.003 } }); break;
    case 'titan': o = { ...LOOKS.titan, clouds: { ...LOOKS.titan.clouds, cover: r(0.75, 1), col: shift([rng.pick(['#d99a45', '#c98f5c', '#b7a45a', '#cf8a6a'])], rng)[0], dark: '#a8722f' }, freq: r(1.2, 2.4) }; break;
    case 'cracked': t = frost(); o = ice(shift(t.pal, rng), { tone: t, crater: r(0, 0.35), crack: r(0.5, 1), relief: 0.45, spec: 0.35, crackCol: rng.pick(['#7a4a32', '#5a6f7a', '#8a6a4a', '#6d3b2e', '#4f8a99']) }); break;
    case 'volcanic': o = rock(shift(rng.pick([['#8a7a2c', '#c9b244', '#e3d071', '#efe6a8', '#c65a24'], ['#5d3a20', '#96602d', '#c89242', '#e3c478', '#7a2d16'], ['#4a4a40', '#777762', '#a3a27e', '#cfcda4', '#a83c1c']]), rng), { crater: 0, volc: r(0.6, 1), lava: 0.12, relief: 0.5, glowCol: !b.real && rng() < 0.15 ? '#4f86ff' : null }); break;
    default: t = frost(); o = ice(shift(t.pal, rng, 12), { tone: t, crater: r(0.6, 1.1), ray: r(0, 0.5), crack: rng() < 0.4 ? r(0.1, 0.4) : 0, two: rng() < 0.15 ? r(0.4, 1) : 0, twoCol: '#3a2c22', marks: marks() });
  }
  if (b.locked && b.water && b.kind === 'planet' && (b.cls === 'terra' || b.cls === 'ocean')) o.eye = b.T < 285 ? 1 : 0.5;
  return { mode: 'solid', ...defaults(rng), ...o };
}
/** Nuvens de vapor sobre um oceano de magma. Na natureza elas talvez o escondessem todo; aqui deixam frestas, por licença poética. */
const magmaSky = (r, rng) => ({ cover: r(0.45, 0.62), col: shift(['#c9b3a0'], rng, 10)[0], dark: '#7a5f50', style: 0, height: 0.008 });
const defaults = (rng) => ({ crater: 0.5, ray: 0, crack: 0, ridge: 0, dune: 0, volc: 0, lava: 0, freq: rng.range(1.3, 2.4), relief: 1, spec: 0, sea: -2, seaCol: '#0a2745', shelf: '#1a5a78', veg: 0, vegCol: '#24441f', ice: 2, two: 0, twoCol: '#2a1d14', belt: 0, mare: 0, eye: 0, hot: 0, crackCol: '#7a4a32', bloom: 0, tone: null, glowCol: null, marks: [], clouds: null, rough: 0.5, boulder: 0, bilobe: 0, ravioli: 0, soft: 0, gain: 1 });
/** Nível do mar no relevo (de -1 a 1) que cobre a fração `water` da superfície. */
export const seaLevel = (water) => clamp((water - 0.5) * 0.95, -0.55, 0.6);
const iceLine = (T) => clamp(0.45 + (T - 262) / 48, 0.35, 1.05);

/** Espalhamento da atmosfera: { ray: profundidade óptica por cor, mie, haze: cor da névoa, H: altura de escala em raios }. */
export function airOf(b) {
  if (!b.P && !(b.gas ?? isGas(b.cls))) return null; const T = Math.max(40, b.T || 100), g = Math.max(0.02, b.M / b.r ** 2), rng = makeRng(hash(b.seed, 0xa12));
  if (b.gas ?? isGas(b.cls)) { const cool = b.cls === 'icegiant' || b.cls === 'neptunian' || b.cls === 'clear' || b.cls === 'subneptune'; return { ray: cool ? [0.03, 0.08, 0.17] : [0.025, 0.032, 0.045], mie: b.cls === 'subneptune' ? 0.12 : 0.03, haze: [1, 0.95, 0.9], H: b.cls === 'puffy' ? 0.02 : 0.006, glow: b.cls === 'silicate' ? 1 : 0 }; }
  if (b.P < 2e-4) return null; const mu = b.air?.[0]?.[0] === 'Dióxido de carbono' ? 44 : 29, H = 8314 * T / (mu * g * 9.81) / (b.r * 6371e3), k = Math.min(b.cls === 'terra' || b.cls === 'ocean' ? 1.1 : b.cls === 'snowball' ? 1.2 : 2.2, b.P ** 0.5), o = { ray: [0.05 * k, 0.12 * k, 0.29 * k], mie: 0.04 * k, haze: [1, 1, 1], H: clamp(H * 2.2, 0.0025, 0.03) };
  if (b.cls === 'mars' || b.cls === 'desert') Object.assign(o, { dust: 1, ray: [0.06 * k, 0.06 * k, 0.07 * k], mie: Math.max(0.09, 0.14 * k), haze: b.id?.endsWith('/marte') ? [1, 0.72, 0.5] : rng.pick([[1, 0.72, 0.5], [1, 0.85, 0.62], [0.95, 0.8, 0.7]]) });
  if (b.cls === 'venus') Object.assign(o, { ray: [0.12, 0.13, 0.15], mie: 0.3, haze: [1, 0.9, 0.68], H: 0.006 }); if (b.cls === 'steam') Object.assign(o, { ray: [0.1, 0.16, 0.24], mie: 0.3, haze: [0.95, 0.98, 1], H: 0.01 });
  if (b.cls === 'hycean') Object.assign(o, { ray: [0.05, 0.15, 0.26], mie: 0.2, haze: [0.85, 1, 1], H: 0.016 });
  if (b.cls === 'titan') Object.assign(o, { ray: [0.02, 0.03, 0.09], mie: 0.5, haze: [1, 0.6, 0.24], H: 0.022 }); if (b.cls === 'molten' || b.cls === 'lava' && b.P > 5) Object.assign(o, { ray: [0.09, 0.08, 0.07], mie: 0.18, haze: [1, 0.66, 0.45], H: 0.01 }); else if (b.cls === 'lava') Object.assign(o, { ray: [0.05, 0.03, 0.02], mie: 0.08, haze: [1, 0.5, 0.3], H: 0.006 });
  const sky = skyOf(b); if (sky) o.ray = sky[1].map((x) => x * k);
  return o;
}
const SKIES = [['azul', [0.05, 0.12, 0.29]], ['verde-azulado', [0.05, 0.17, 0.2]], ['lilás', [0.1, 0.085, 0.22]], ['azul-pálido', [0.055, 0.1, 0.19]]];
/** Cor do céu de um mundo com ar transparente: [nome, espalhamento por cor], ou null se o ar for opaco. */
export function skyOf(b) { return b.cls !== 'terra' && b.cls !== 'ocean' && b.cls !== 'snowball' ? null : SKIES[b.real || b.bio === 2 ? 0 : b.P > 6 ? 3 : [0, 0, 0, 0, 0, 0, 1, 2][hash(b.seed, 0x5c1e) % 8]]; }
