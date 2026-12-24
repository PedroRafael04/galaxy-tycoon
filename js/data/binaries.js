// Buracos negros estelares e estrelas duplas que existem de verdade.
// Massas, raios e luminosidades em unidades solares; sep: semieixo da órbita (UA); days: período. O que não foi medido o modelo estima.
// Fontes: Gaia Collaboration (2024), El-Badry et al. (2023), Miller-Jones et al. (2021), Sahu et al. (2025), Corral-Santana et al. (2016),
// Orosz et al. (2009, 2019), Ramachandran et al. (2022), Doyle et al. (2011), Wang e Liu (2024).

/** Mesmo formato de SPECIALS (stars-famous.js). `late`: ocupam os últimos números, sem renumerar ninguém. */
export const HOLES = [
  { id: 'gaiabh1', name: 'Gaia BH1', con: 'Oph', ra: 262.1712, dec: -0.5811, ly: 1560, M: 9.6, note: 'O buraco negro conhecido mais próximo da Terra. Não engole nada: foi achado em 2022 porque uma estrela parecida com o Sol gira em torno do vazio.' },
  { id: 'gaiabh2', name: 'Gaia BH2', con: 'Cen', ra: 207.5697, dec: -59.239, ly: 3800, M: 8.9, note: 'Adormecido, na companhia de uma gigante vermelha que leva três anos e meio para dar a volta nele.' },
  { id: 'gaiabh3', name: 'Gaia BH3', con: 'Aql', ra: 294.8278, dec: 14.9318, ly: 1926, M: 32.7, note: 'O buraco negro estelar mais pesado conhecido na Via Láctea. A companheira é uma gigante muito antiga e quase sem metais.' },
  { id: 'v404cygni', name: 'V404 Cygni', alias: 'GS 2023+338', con: 'Cyg', ra: 306.0159, dec: 33.8673, ly: 7800, M: 9, note: 'Passa décadas quieto e então explode em raios X, como em 1989 e em 2015.' },
  { id: 'a0620', name: 'A0620−00', alias: 'V616 Monocerotis', con: 'Mon', ra: 95.6856, dec: -0.3456, ly: 3460, M: 6.6, note: 'A companheira, uma anã laranja, dá uma volta completa em menos de oito horas.' },
  { id: 'grs1915', name: 'GRS 1915+105', alias: 'V1487 Aquilae', con: 'Aql', ra: 288.7982, dec: 10.9456, ly: 28000, M: 12.4, spin: 0.98, note: 'O primeiro microquasar: gira quase no limite e já lançou jatos que pareciam mais rápidos que a luz.' },
  { id: 'groj1655', name: 'GRO J1655−40', alias: 'V1033 Scorpii', con: 'Sco', ra: 253.5006, dec: -39.8458, ly: 10400, M: 5.4, spin: 0.7, note: 'Cruza a galáxia a mais de 100 km/s, empurrado pela supernova que o criou.' },
  { id: 'maxij1820', name: 'MAXI J1820+070', alias: 'ASASSN-18ey', con: 'Oph', ra: 275.0914, dec: 7.1853, ly: 9650, M: 7, note: 'Em 2018 brilhou tanto que dava para vê-lo com um telescópio amador.' },
  { id: 'ogle0462', name: 'OGLE-2011-BLG-0462', alias: 'MOA-2011-BLG-191', con: 'Sgr', ra: 267.9175, dec: -29.8906, ly: 4960, M: 7.15, note: 'O único buraco negro solitário já confirmado. Foi visto só porque sua gravidade desviou a luz de uma estrela distante.' },
  { id: 'lmcx1', name: 'LMC X-1', con: 'Dor', gal: '@lmc', ra: 84.9113, dec: -69.7433, M: 10.9, spin: 0.92, note: 'Fica na Grande Nuvem de Magalhães e se alimenta do vento de uma estrela azul de quase 32 sóis.' },
  { id: 'm33x7', name: 'M33 X-7', con: 'Tri', gal: '@m33', ra: 23.4923, dec: 30.535, M: 11.4, spin: 0.84, note: 'Na Galáxia do Triângulo. Vista da Terra, a companheira o eclipsa a cada três dias e meio.' },
].map((o) => ({ late: true, g: 'hole', kind: 'bh', sp: 'Buraco negro', ...o }));

/** a: estrela do banco; to: outra que já está nele; b: companheira que só existe aqui. */
export const PAIRS = [
  { a: 'rigilkentaurus', to: 'toliman', sep: 23.3, e: 0.52, days: 29184 }, { a: 'sirius', to: 'siriusb', sep: 19.8, e: 0.59, days: 18309 }, { a: 'procyon', to: 'procyonb', sep: 15, e: 0.4, days: 14912 },
  { a: 'cygnusx1', sep: 0.244, e: 0.019, days: 5.6, b: { name: 'Cygnus X-1', kind: 'bh', sp: 'Buraco negro', M: 21.2, spin: 0.98, g: 'hole', note: 'O primeiro objeto amplamente aceito como buraco negro. Engole o vento da supergigante HDE 226868.' } },
  { a: 'gaiabh1', sep: 1.4, e: 0.45, days: 185.6, b: { name: 'Companheira de Gaia BH1', sp: 'G2V', M: 0.93, R: 0.99, T: 5850, L: 1.03 } },
  { a: 'gaiabh2', sep: 4.96, e: 0.52, days: 1277, b: { name: 'Companheira de Gaia BH2', sp: 'K0III', kind: 'rgb', M: 1.07, R: 7.8, T: 4604, L: 24.6 } },
  { a: 'gaiabh3', sep: 16.2, e: 0.73, days: 4253, b: { name: 'Companheira de Gaia BH3', sp: 'G5III', kind: 'sub', M: 0.76, R: 4.94, T: 5212, L: 16.2, feh: -2.56, age: 12 } },
  { a: 'v404cygni', sep: 0.145, e: 0, days: 6.47, b: { name: 'Companheira de V404 Cygni', sp: 'K3III', kind: 'sub', M: 0.7, R: 6, T: 4800 } },
  { a: 'a0620', sep: 0.0176, e: 0, days: 0.323, b: { name: 'Companheira de A0620−00', sp: 'K5V', M: 0.4, R: 0.67, T: 4600 } },
  { a: 'grs1915', sep: 0.4815, e: 0, days: 33.85, b: { name: 'Companheira de GRS 1915+105', sp: 'K1III', kind: 'rgb', M: 0.5, R: 17, T: 4100 } },
  { a: 'groj1655', sep: 0.0737, e: 0, days: 2.62, b: { name: 'Companheira de GRO J1655−40', sp: 'F6IV', kind: 'sub', M: 1.45, R: 4.1, T: 6500 } },
  { a: 'maxij1820', sep: 0.0298, e: 0, days: 0.685, b: { name: 'Companheira de MAXI J1820+070', sp: 'K4V', M: 0.49, R: 1.18, T: 4300 } },
  { a: 'lmcx1', sep: 0.17, e: 0, days: 3.909, b: { name: 'Companheira de LMC X-1', sp: 'O7III', kind: 'bright', M: 31.8, R: 17, T: 33200, age: 0.005 } },
  { a: 'm33x7', sep: 0.164, e: 0.018, days: 3.453, b: { name: 'Companheira de M33 X-7', sp: 'O9II', kind: 'bright', M: 38, R: 20.5, T: 31000, age: 0.0045 } },
  { a: 'kepler16', ab: true, sep: 0.2243, e: 0.159, days: 41.08, b: { name: 'Kepler-16 B', sp: 'M5V', M: 0.2026, R: 0.2262, T: 3100, L: 0.0043 } },
  { a: 'kepler34', ab: true, sep: 0.2288, e: 0.521, days: 27.796, b: { name: 'Kepler-34 B', sp: 'G', M: 1.0208, R: 1.0927, T: 5867, L: 1.28 } },
  { a: 'kepler35', ab: true, sep: 0.1762, e: 0.142, days: 20.734, b: { name: 'Kepler-35 B', sp: 'G', M: 0.8094, R: 0.7861, T: 5202, L: 0.41 } },
  { a: 'nnser', ab: true, sep: 0.00434, e: 0, days: 0.13008, b: { name: 'NN Ser B', sp: 'M4V', M: 0.111, R: 0.149, T: 2920, L: 0.0014 } },
  { a: 'kepler47', ab: true, sep: 0.0814, e: 0.029, days: 7.448, b: { name: 'Kepler-47 B', sp: 'M4V', M: 0.342, R: 0.338, T: 3357, L: 0.013 } },
  { a: 'toi1338', ab: true, sep: 0.1321, e: 0.156, days: 14.609, b: { name: 'TOI-1338 B', sp: 'M4V', M: 0.307, R: 0.309, T: 3317, L: 0.0104 } },
];
