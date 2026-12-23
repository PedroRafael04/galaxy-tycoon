# Galaxy Tycoon

Jogo de magnata em escala cósmica. Voo livre por um universo observável procedural (93 bilhões de anos-luz de diâmetro), galáxias visitáveis até o buraco negro central e compra por contrato, com preço baseado nos recursos naturais.

| Andrômeda | Sombrero |
|---|---|
| ![Andrômeda](docs/andromeda.jpg) | ![Galáxia do Sombrero](docs/sombrero.jpg) |
| **Buraco negro de M87** | **Centaurus A** |
| ![Buraco negro central de M87 com disco e jatos](docs/buraco-negro-m87.jpg) | ![Centaurus A](docs/centaurus-a.jpg) |

## Rodar

Não há etapa de build: são módulos ES e Three.js 0.170 via CDN.

    npm run dev     # http://localhost:5173
    npm test        # testes do universo e da economia (Node 20+)

## Estrutura

| Pasta | Responsabilidade |
|---|---|
| `js/config.js` | Constantes: semente, escalas, velocidades, saldo inicial |
| `js/core/` | RNG determinístico, ruído, formatação de números |
| `js/data/` | Banco fixo de objetos reais (Atlas) |
| `js/universe/` | Células, galáxias, Atlas, nomes, recursos, cosmologia, posições |
| `js/render/` | Campo de pontos, galáxias volumétricas, buraco negro, shaders |
| `js/flight/` | Nave, assistência, viagem automática, entrada |
| `js/game/` | Saldo, propriedades, salvamento |
| `js/ui/` | HUD, ficha, contrato, Bússola Estelar, radar e catálogo |
| `tools/` | Gerador do banco do Grupo Local |

`universe` e `game` não dependem de Three.js nem do DOM. Novas regras de economia entram em `js/game/`; preços por kg, em `js/universe/resources.js`.

## Decisões de arquitetura

- **Posição em duas partes** (`position.js`): célula inteira + deslocamento em double. Permite ir de 46 bilhões de anos-luz a frações de UA sem tremor.
- **Hierarquia de 6 malhas** (`cells.js`): cada nível é 4x maior e guarda galáxias mais raras. Todo ponto de luz é uma galáxia comprável, identificada por `nível.x.y.z.n`.
- **Origem flutuante**: a câmera fica em (0,0,0) e o universo se move.
- **Buraco negro** (`nucFrag`): integração de raios na métrica de Schwarzschild. O spin altera a borda interna do disco, mas não o arrasto do espaço-tempo (Kerr).

## Objetos reais (Bússola Estelar)

O jogo traz 183 galáxias e quasares reais, que nunca são sorteados:

- `js/data/local-group.js`: 129 galáxias do Grupo Local e da sua periferia. É **gerado** por `tools/build_local_group.py` a partir do [Local Volume Database](https://github.com/apace7/local_volume_database) (Pace 2025, CC0).
- `js/data/famous.js`: 53 objetos célebres, curados à mão. Coordenadas, tamanhos e ângulos foram conferidos com o [OpenNGC](https://github.com/mattiaverga/OpenNGC) (CC BY-SA 4.0), e o sentido dos braços das principais espirais com o Digitized Sky Survey.
- A Via Láctea fica em `js/universe/galaxy.js`.

Cada objeto está na direção e distância reais, com o disco inclinado como o vemos da Terra. O que não foi medido é preenchido pelo modelo do jogo e aparece como **estimado** na ficha. Valores disputados, como a massa de Phoenix A, trazem uma nota.

Para acrescentar um objeto, inclua uma linha em `famous.js` (os campos estão descritos no topo do arquivo) e rode `npm test`.

Dentro de 5,6 milhões de anos-luz da Terra só existem galáxias reais.

## Cuidado ao mexer

Mudar a ordem de chamadas do RNG em `cells.js` ou `galaxy.js`, ou a `UNIVERSE_SEED`, altera o universo inteiro e invalida os ids dos saves. Os ids do Atlas (`@m31`) também não podem mudar. Se for necessário, incremente `SAVE_VERSION`.
