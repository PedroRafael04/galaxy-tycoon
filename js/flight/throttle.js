// Acelerador: tudo em log10 de anos-luz por segundo. Regras puras, sem Three.js, para os testes.
import { AU_PER_LY, LY_M, SPEED_MAX, SPEED_MIN } from '../config.js';

export const NOTCH = 0.1;   // um clique da roda: 26% a mais; dez cliques, dez vezes
export const HOLD = 0.7;    // teclas + e −: ordens de grandeza por segundo
const RAMP = 1.2;           // a nave ganha no máximo isto (ordens de grandeza por segundo)
const START = 1.2;          // partindo do repouso, começa este tanto abaixo do acelerador
const FALL = 3;             // com a assistência segurando, o acelerador desce até o limite neste ritmo

export const clampThrottle = (x) => Math.max(SPEED_MIN, Math.min(SPEED_MAX, x));

/** Ritmo da nave neste quadro: sobe aos poucos até `want`, desce na hora. `prev` nulo: ela estava parada. */
export const pace = (prev, want, dt) => Math.min(want, (prev ?? want - START) + RAMP * dt);

/** Acelerador sob o limite da assistência. Ele acompanha a velocidade real: se ficasse alto e escondido, a nave seria arremessada ao sair do limite. */
export const follow = (throttle, cap, dt) => (throttle <= cap ? throttle : clampThrottle(Math.max(cap, throttle - FALL * dt)));

// ---- Passar por um sistema estelar não é entrar nele ----
const GRIP = 400;           // raios da estrela que contam como estar junto dela
const SLOW = 0.6;           // parte da região do sistema que a nave pode percorrer por segundo e ainda entrar
/** Tamanho da região de um sistema, em anos-luz. Onde as estrelas se amontoam, cada uma só manda até a metade do caminho da vizinha. */
export const zoneOf = ({ R, reach = 0, next = Infinity }) => Math.min(Math.max(R * GRIP, reach), next * 0.5);
/** A velocidade é baixa o bastante para entrar em uma região deste tamanho? */
export const slowFor = (speed, zone) => speed <= zone * SLOW;
/** Entra no sistema quem está na região dele e pede pouca velocidade, ou quem parou junto de um planeta ou da própria estrela. */
export const enters = (star, want, speed, landed = false) => { const zone = zoneOf(star); return (star.d < zone && slowFor(want, zone)) || (slowFor(speed, zone) && (landed || star.d < Math.min(star.R * GRIP, (star.next ?? Infinity) * 0.25))); };
/** Quem entrou continua dentro até se afastar com folga, para a assistência não ligar e desligar na borda. */
export const stays = (star, landed = false) => landed || star.d < zoneOf(star) * 1.6;

// ---- Perto do chão ----
export const EYE = 12.8;    // metros entre os olhos do piloto, na ponte, e o chão com a nave pousada
export const AFLOAT = 7;    // o mesmo no mar, onde o casco afunda um pouco e as pernas ficam recolhidas
/** Até onde os olhos do piloto descem neste lugar. */
export const lowest = (site) => (site.gas ? EYE : site.rest ?? EYE);
/** Limite da assistência, em m/s. @param alt metros até o chão @param down quanto a nave aponta para baixo, de -1 (sobe) a 1 (desce) */
export const groundCap = (alt, down) => (down < -0.05 ? 60 + alt * 3 : Math.max(1, alt - EYE) / Math.max(down, 0.2) + (down < 0.3 ? 25 : 0));
export const LIFT = 20 / LY_M; // perto do chão o acelerador não desce abaixo disto (20 m/s), para a nave conseguir sair dali
/** Descida do pouso automático, em m/s: rápida no alto, suave no toque. */
export const sinkRate = (gap) => Math.max(1.2, Math.min(gap * 0.85, 4e5));

/** Giro da roda (ou dos dedos no trackpad) em passos do acelerador. */
export const wheelStep = (deltaY, mode = 0) => { const px = deltaY * (mode === 1 ? 33 : mode === 2 ? 100 : 1); return -Math.sign(px) * Math.min(1, Math.abs(px) / 100) * NOTCH || 0; };

const lg = Math.log10, KM = lg(LY_M / 1000), AU = lg(AU_PER_LY), words = (k) => (k < 3 ? String(10 ** k) : k < 6 ? `${10 ** (k - 3)} mil` : k < 9 ? `${10 ** (k - 6)} ${k === 6 ? 'milhão' : 'milhões'}` : `${10 ** (k - 9)} bilhão`);
const slow = Array.from({ length: 3 }, (_, k) => ({ at: k - lg(LY_M), text: `${10 ** k} m/s` })); // rente ao chão
const row = (from, to, zero, unit) => Array.from({ length: to - from + 1 }, (_, i) => ({ at: from + i - zero, text: from + i >= 0 && (from + i) % 2 === 0 ? `${words(from + i)} ${unit}` : '' }));
/** Traços da régua: potências de dez em km/s, UA/s e anos-luz/s. */
export const TICKS = [...slow, ...row(0, 7, KM, 'km/s'), ...row(0, 3, AU, 'UA/s'), ...row(-1, 9, 0, 'a.l./s')].filter((t) => t.at >= SPEED_MIN - 0.01 && t.at <= SPEED_MAX);
