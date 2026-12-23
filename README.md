# Galaxy Tycoon

Jogo de magnata em escala cósmica. Voo livre por um universo observável procedural (93 bilhões de anos-luz de diâmetro), galáxias em que se pode entrar, estrelas com ficha técnica própria, buracos negros centrais e compra por contrato, com preço baseado nos recursos naturais.

| Andrômeda | Sombrero |
|---|---|
| ![Andrômeda](docs/andromeda.jpg) | ![Galáxia do Sombrero](docs/sombrero.jpg) |
| **Buraco negro de M87** | **Centaurus A** |
| ![Buraco negro central de M87 com disco e jatos](docs/buraco-negro-m87.jpg) | ![Centaurus A](docs/centaurus-a.jpg) |

![Interior da Via Láctea, visto da vizinhança do Sol](docs/interior.jpg)

Sol, Betelgeuse, Naos, Eta Carinae, Pulsar do Caranguejo e La Superba:

![Seis estrelas de tipos diferentes](docs/estrelas.jpg)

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
| `js/stellar/` | Censo das estrelas, densidade, evolução estelar, estrelas reais, ficha |
| `js/render/` | Campo de pontos, galáxias volumétricas, céu interno, estrelas de perto, buraco negro, shaders |
| `js/flight/` | Nave, assistência, viagem automática, entrada |
| `js/game/` | Saldo, propriedades, salvamento |
| `js/ui/` | HUD, ficha, contrato, Bússola Cósmica, radar e catálogo |
| `tools/` | Geradores do banco do Grupo Local e do catálogo de estrelas |

`universe`, `stellar` e `game` não dependem de Three.js nem do DOM. Novas regras de economia entram em `js/game/`; preços por kg, em `js/universe/resources.js`.

## Decisões de arquitetura

- **Posição em duas partes** (`position.js`): célula inteira + deslocamento em double. Permite ir de 46 bilhões de anos-luz a frações de UA sem tremor.
- **Hierarquia de 6 malhas** (`cells.js`): cada nível é 4x maior e guarda galáxias mais raras. Todo ponto de luz é uma galáxia comprável, identificada por `nível.x.y.z.n`.
- **Origem flutuante**: a câmera fica em (0,0,0) e o universo se move.
- **Buraco negro** (`nucFrag`): integração de raios na métrica de Schwarzschild. O spin altera a borda interna do disco, mas não o arrasto do espaço-tempo (Kerr).

## O interior das galáxias

O número de estrelas declarado na ficha é exato: a Via Láctea tem 200.000.000.000 e cada uma tem número, lugar e ficha próprios. Como nenhum computador guarda ou desenha tudo isso, o censo (`js/stellar/census.js`) funciona por demanda:

1. A galáxia é uma caixa com N estrelas. A caixa mostra as suas 24 mais brilhantes e reparte as demais entre oito caixas menores, na proporção da densidade de braços, disco e bojo. A soma nunca muda, e o sorteio é sempre o mesmo.
2. A nave abre primeiro as caixas que podem conter as estrelas mais brilhantes vistas dali, até cerca de 42 mil pontos na tela. Galáxias pequenas, como Segue 1 (1.562 estrelas), aparecem inteiras.
3. O identificador é `galáxia*número`, e `byNumber(n)` encontra qualquer estrela descendo a árvore. `npm test` confere a conservação da soma e enumera Segue 1 por completo.

Massa e idade seguem a função de massa de Kroupa. `evolution.js` transforma as duas em fase, luminosidade, raio e temperatura com receitas aproximadas. Buracos negros estelares não entram na conta e estrelas duplas são tratadas como estrelas separadas.

## Nomes das estrelas geradas

`js/stellar/names.js` dá a cada estrela uma designação como `HZS KQ4827-M7B3`:

- **Sigla:** o levantamento, conforme o tipo da estrela (`RDS` anãs vermelhas, `HZS` parecidas com o Sol, `OBA` quentes, `RGC` gigantes, `SGC` supergigantes, `WD`, `WR`, `PSR` e outras). HD, TOI e Kepler ficaram de fora porque pertencem a estrelas reais.
- **Código:** o número da estrela embaralhado por uma conta reversível. É único na galáxia, tem só o comprimento de que ela precisa e funciona na busca da Bússola Cósmica.

O identificador salvo continua sendo `galáxia*número`; o nome é só apresentação.

## Estrelas reais

São 615, em `js/data/stars-catalog.js` e `js/data/stars-famous.js`:

- O catálogo é **gerado** por `tools/build_stars.py` a partir do [HYG Database v4.1](https://github.com/astronexus/HYG-Database) e mantém a licença CC BY-SA 4.0 da fonte: estrelas com nome próprio, vizinhas a menos de 20 anos-luz, as mais brilhantes do céu e as 27 da bandeira do Brasil.
- A curadoria traz medidas da literatura e objetos fora do HYG: hipergigantes, Wolf-Rayet, pulsares, magnetares, estrelas S de Sagittarius A* e estrelas de outras galáxias.

A menos de 25 anos-luz do Sol só existem estrelas reais, e nenhuma sorteada é mais brilhante que a magnitude 3,3 vista da Terra. Por isso as constelações aparecem com o desenho certo.

## Galáxias reais

O jogo traz 183 galáxias e quasares reais, que nunca são sorteados:

- `js/data/local-group.js`: 129 galáxias do Grupo Local e da sua periferia. É **gerado** por `tools/build_local_group.py` a partir do [Local Volume Database](https://github.com/apace7/local_volume_database) (Pace 2025, CC0).
- `js/data/famous.js`: 53 objetos célebres, curados à mão. Coordenadas, tamanhos e ângulos foram conferidos com o [OpenNGC](https://github.com/mattiaverga/OpenNGC) (CC BY-SA 4.0), e o sentido dos braços das principais espirais com o Digitized Sky Survey.
- A Via Láctea fica em `js/universe/galaxy.js`.

Cada objeto está na direção e distância reais, com o disco inclinado como o vemos da Terra. O que não foi medido é preenchido pelo modelo do jogo e aparece como **estimado** na ficha. Valores disputados, como a massa de Phoenix A, trazem uma nota.

Para acrescentar um objeto, inclua uma linha em `famous.js` (os campos estão descritos no topo do arquivo) e rode `npm test`.

Dentro de 5,6 milhões de anos-luz da Terra só existem galáxias reais.

## Cuidado ao mexer

Mudar a ordem de chamadas do RNG em `cells.js`, `galaxy.js` ou `census.js`, ou a `UNIVERSE_SEED`, altera o universo inteiro e invalida os ids dos saves. Os ids do Atlas (`@m31`) também não podem mudar. Se for necessário, incremente `SAVE_VERSION`.
