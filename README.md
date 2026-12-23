# Galaxy Tycoon

Jogo de magnata em escala cósmica. Voo livre por um universo observável procedural (93 bilhões de anos-luz de diâmetro), galáxias visitáveis até o buraco negro central e compra por contrato, com preço baseado nos recursos naturais.

| Galáxia anelar | Buraco negro com jatos |
|---|---|
| ![Galáxia anelar](docs/galaxia-anelar.jpg) | ![Buraco negro com disco de acreção e jatos](docs/buraco-negro.jpg) |

## Rodar

Não há etapa de build: são módulos ES e Three.js 0.170 via CDN.

    npm run dev     # http://localhost:5173
    npm test        # testes do universo e da economia (Node 20+)

## Estrutura

| Pasta | Responsabilidade |
|---|---|
| `js/config.js` | Constantes: semente, escalas, velocidades, saldo inicial |
| `js/core/` | RNG determinístico, ruído, formatação de números |
| `js/universe/` | Células, galáxias, nomes, recursos, cosmologia, posições |
| `js/render/` | Campo de pontos, galáxias volumétricas, buraco negro, shaders |
| `js/flight/` | Nave, assistência, viagem automática, entrada |
| `js/game/` | Saldo, propriedades, salvamento |
| `js/ui/` | HUD, ficha, contrato, radar e catálogo |

`universe` e `game` não dependem de Three.js nem do DOM. Novas regras de economia entram em `js/game/`; preços por kg, em `js/universe/resources.js`.

## Decisões de arquitetura

- **Posição em duas partes** (`position.js`): célula inteira + deslocamento em double. Permite ir de 46 bilhões de anos-luz a frações de UA sem tremor.
- **Hierarquia de 6 malhas** (`cells.js`): cada nível é 4x maior e guarda galáxias mais raras. Todo ponto de luz é uma galáxia comprável, identificada por `nível.x.y.z.n`.
- **Origem flutuante**: a câmera fica em (0,0,0) e o universo se move.
- **Buraco negro** (`nucFrag`): integração de raios na métrica de Schwarzschild. O spin altera a borda interna do disco, mas não o arrasto do espaço-tempo (Kerr).

## Cuidado ao mexer

Mudar a ordem de chamadas do RNG em `cells.js` ou `galaxy.js`, ou a `UNIVERSE_SEED`, altera o universo inteiro e invalida os ids dos saves. Se for necessário, incremente `SAVE_VERSION`.
