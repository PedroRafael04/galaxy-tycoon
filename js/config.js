// Constantes globais do jogo. Tudo que é "botão de balanceamento" mora aqui.

/** Semente do universo. Mudar este número cria outro universo inteiro. */
export const UNIVERSE_SEED = 0x6a1a27;

// ---- Escalas físicas (unidade de distância do jogo: ano-luz) ----
export const UNIVERSE_RADIUS = 46.5e9;   // raio comóvel do universo observável
export const CELL = 8e6;                 // aresta da célula-base
export const LEVELS = 6;                 // níveis da hierarquia; cada um é 4x maior que o anterior
export const VIEW_CELLS = 8;             // raio de células carregadas por nível

export const LY_M = 9.4607e15;           // metros por ano-luz
export const AU_PER_LY = 63241.1;
export const C_KMS = 299792.458;
export const MSUN_KG = 1.98847e30;
export const RS_LY_PER_MSUN = 2953.25 / LY_M; // raio de Schwarzschild por massa solar

// ---- Voo ----
export const SPEED_MIN = -14;            // log10 de anos-luz por segundo (−14: cerca de 0,1 km/s, para pousar o olhar em um asteroide)
export const SPEED_MAX = 9.7;

// ---- Economia ----
export const START_BALANCE = 1e43;       // US$ 10 tredecilhões

export const SAVE_KEY = 'galaxy-tycoon/save';
export const SAVE_VERSION = 1;
