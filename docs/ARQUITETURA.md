# Arquitetura do Galaxy Tycoon

Como o jogo funciona por dentro e o que respeitar ao mexer nele. A apresentação está no [README](../README.md).

Não há etapa de build: são módulos ES e Three.js 0.170 via CDN.

## Estrutura

| Pasta | Responsabilidade |
|---|---|
| `js/config.js` | Constantes: semente, escalas, velocidades, saldo inicial |
| `js/core/` | RNG determinístico, ruído, formatação de números |
| `js/data/` | Banco fixo de objetos reais (Atlas) |
| `js/universe/` | Células, galáxias, Atlas, nomes, recursos, cosmologia, posições |
| `js/stellar/` | Censo das estrelas, densidade, evolução estelar, estrelas reais, ficha |
| `js/planet/` | Sistemas estelares: gerador, física, aparência, ficha, banco de mundos reais, relevo e rotação |
| `js/nebula/` | Catálogo de nebulosas de cada galáxia, aparência e ficha |
| `js/compass/` | Busca da Bússola Cósmica: tipos, filtros, varredura e processo paralelo |
| `js/render/` | Campo de pontos, galáxias volumétricas, céu interno, estrelas de perto, buraco negro, shaders |
| `js/flight/` | Nave, assistência, viagem automática, entrada, passeio a pé e no veículo |
| `js/game/` | Saldo, propriedades, salvamento, configurações |
| `js/ui/` | HUD, ficha, contrato, Bússola Cósmica e catálogo |
| `assets/models/` | Modelos 3D da nave e do veículo, em GLB, como saíram do editor |
| `assets/maps/` | Mapas reais da Terra, da Lua, de Marte, de Júpiter e de três luas de Júpiter |
| `tools/` | Geradores do banco do Grupo Local, do catálogo de estrelas, das formas das nebulosas, dos exoplanetas e das luas |

**Fontes:** Oxanium nos títulos e números (`--head`, em `css/style.css`) e IBM Plex Sans nos textos. Só o contrato usa a serifa Abril Fatface (`--deed`), porque imita um documento de papel.

`universe`, `stellar`, `compass` e `game` não dependem de Three.js nem do DOM. Novas regras de economia entram em `js/game/`; preços por kg, em `js/universe/resources.js`.

## Decisões de arquitetura

- **Posição em duas partes** (`position.js`): célula inteira + deslocamento em double. Permite ir de 46 bilhões de anos-luz a frações de UA sem tremor.
- **Hierarquia de 6 malhas** (`cells.js`): cada nível é 4x maior e guarda galáxias mais raras. Todo ponto de luz é uma galáxia comprável, identificada por `nível.x.y.z.n`.
- **Origem flutuante**: a câmera fica em (0,0,0) e o universo se move.
- **Buraco negro central** (`js/universe/core.js`): `coreOf(g)` devolve um objeto selecionável, `{ central, id, g, pos, R }`, com o id da galáxia seguido de `!`. Os dados vêm de `describe(g).bh`. Clicável em toda a galáxia, ganha marca e nome a menos de `CORE_NEAR` raios do centro.
- **Desenho dele** (`nucFrag`): integração de raios na métrica de Schwarzschild. O spin altera a borda interna do disco, mas não o arrasto do espaço-tempo (Kerr).

## Carregamento e placa de vídeo

O jogo desenha por WebGL 2, ou seja, pela placa de vídeo. CUDA não é acessível a partir do navegador.

- **Aquecimento** (`js/render/warmup.js`): antes do título, a tela de carregamento compila todos os shaders em paralelo, faz cada um desenhar poucos pixels, envia os mapas dos planetas à placa, gera a Via Láctea e abre o lugar onde a partida parou.
- **Programas vivos:** o Three.js apaga um programa quando o último material que o usa é descartado. O `kit` do aquecimento guarda um exemplar de cada tipo, para nada recompilar durante o voo. **Todo material novo criado durante o jogo precisa entrar em `Warmup.collect()`.**
- **Qualidade** (`Governor`, em `js/render/gpu.js`): mede o tempo real da placa e só reduz a resolução quando ela é o gargalo. Se o atraso é do processador, reduz o número de estrelas. Com folga, recupera o detalhe e calcula a imagem em até 1,41 vez a resolução da tela, menos nas placas de entrada e integradas. Se a placa passa de 34 ms, desce dois degraus de uma vez.
- **Tipo da placa** (`tierOf`): `entry` são as dedicadas de entrada (MX, GT, GTX mais simples). Elas começam no Médio, e as integradas, no Baixo (`advised`).
- **Galáxia por dentro** (`Galaxies.veil`): com a nave dentro da galáxia, o volume cobre a tela inteira e era quase todo o custo do quadro (43 ms na MX450). No Baixo e no Médio, ou depois que o `Governor` precisou reduzir a resolução uma vez, ele é calculado à parte, em meia resolução, e composto na mesma ordem (10 ms). No Alto, com folga, nada muda.
- **Blocos do terreno** (`resend`, em `terrain.js`): entre dois blocos, só os três números que mudam vão para a placa. Marcar `uniformsNeedUpdate` reenviaria todos, centenas de vezes por quadro.
- **Placa errada:** no Windows, o navegador pode ignorar o pedido pela placa dedicada. A abertura informa a placa em uso e, se for a integrada ou o processador, explica como trocar.
- **Medidor:** a tecla `M` mostra quadros por segundo, pior quadro, tempo da placa e do processador e resolução.
- **Módulo novo:** acrescente-o à lista de `modulepreload` do `index.html`; `npm test` acusa se faltar.

### O compilador do Windows

No Windows, o navegador traduz os shaders para Direct3D, e esse compilador tem duas armadilhas. Elas travavam o jogo por minutos em notebooks, até o navegador derrubar o WebGL: a imagem ficava em branco, com a interface viva.

- **Laço de tamanho conhecido é desenrolado**, e cada função é copiada em cada chamada. O shader dos mundos sólidos levava mais de 90 segundos. Nos shaders pesados, o limite dos laços soma `uNil`, um `uniform int` que ninguém define e vale sempre 0: o compilador não sabe disso e mantém o laço.
- **Shader com mais de uma saída é compilado de novo no primeiro uso**, e aí a placa inteira espera. Por isso `solidFrag`, `deckFrag` (nuvens) e `gasFrag` escrevem em uma imagem só, com os números empacotados, e `joinFrag`, que não calcula nada, os separa nos três mapas.
- **Toda textura que o shader declara precisa existir na placa**, mesmo sem uso: do contrário o desenho é recusado em silêncio. Era o que deixava Mercúrio preto.

### Quando o WebGL cai

`mend`, em `js/main.js`, trata `webglcontextlost`: salva, mostra a tela de carregamento, espera a placa voltar e baixa a predefinição um nível se ela estava sobrecarregada. `Engine.revive` refaz o que a própria placa tinha desenhado, porque o Three.js só reenvia o que veio do processador. **Todo alvo de desenho que dura mais de um quadro precisa ser refeito em um `revive`.** Sem resposta em 20 segundos, o jogo oferece recarregar a página. Para testar, no console: `x = __game.engine.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext()` e, depois, `x.restoreContext()`.

## Configurações e pausa

`js/game/settings.js` define as opções (`OPTIONS`), as predefinições (`PRESETS`) e o que cada nível significa (`DETAIL`), sem conhecer a interface nem o desenho. `Settings.on` avisa quem escuta quais chaves mudaram.

- **Aplicação:** `Engine.tune` cuida do desenho; `main.js`, da interface. `js/ui/settings.js` monta as abas a partir de `OPTIONS`.
- **Opção nova:** acrescente-a a `OPTIONS`, trate-a em `tune` ou em `main.js` e ponha o controle na aba. Gravações antigas recebem o padrão, e valores inválidos são recusados por `clean`.
- **Predefinições:** "Alto" é o jogo original, e `npm test` confere isso. A predefinição ativa é deduzida dos valores (`presetOf`), não gravada.
- **Ajuste automático:** o `Governor` parte do que o jogador escolheu. Só amplia a imagem se a resolução for de 100% ou mais, e considera o limite de quadros para não confundir 30 por escolha com lentidão.
- **Onde ficam:** só no navegador, e não na nuvem, porque dependem do aparelho.
- **Idioma:** `LANGUAGES` lista os idiomas; `ready: false` mostra "em breve". Os textos ainda estão no código, e extraí-los para um dicionário é o primeiro passo da tradução.
- **Tamanho da interface:** `--ui` amplia os painéis com `zoom`. `fit`, em `main.js`, limita o valor ao que cabe e troca as classes `w1480`, `w1240` e `w940`, que substituem media queries: elas dependem da largura dividida pelo tamanho escolhido.
- **Pausa:** `held` interrompe `ship.update`, o relógio dos planetas e o HUD, mas o desenho continua, para as configurações terem efeito visível. `toTitle` salva a posição e, no meio de uma viagem automática, salva o destino.

## Desvio para o vermelho

`js/universe/reddening.js` tinge a luz das galáxias conforme a distância até a **nave**: vermelho, laranja, amarelo e, na chegada, a cor real.

- **Física:** o desvio z vem da mesma cosmologia da ficha, e o azul e o verde caem como na lei de Wien.
- **Licença poética:** `stretch` realça os desvios pequenos, para a cor mudar durante a viagem toda, e `MOST` limita o efeito para nada sumir do céu. A ficha mostra sempre o z verdadeiro, visto da Terra e daqui.
- **Uma conta só:** a tabela do shader dos pontos (`REDDEN_GLSL`) é gerada das mesmas funções.
- **Destino:** a galáxia selecionada ganha um brilho próprio enquanto é pequena demais para se ver (`Galaxies.light`).

## Acelerador

**Entrada em sistemas.** `ship.guest` guarda o id da estrela principal do sistema em que a nave entrou, e só ele aciona a assistência de estrelas e planetas. As regras estão em `js/flight/throttle.js`:

- `zoneOf` é a região do sistema. Onde as estrelas se amontoam, ela vai só até a metade da distância até a vizinha (`StarField.beyond`).
- `enters` exige que o acelerador peça menos de 60% dessa região por segundo, ou que a nave esteja parada junto de um planeta ou da estrela. `stays` dá folga na saída.
- Em `engine.frame`, planetas e órbitas só são montados para quem vai devagar, já entrou ou escolheu aquele sistema.

`js/flight/throttle.js` guarda as regras, em log10 de anos-luz por segundo e sem Three.js, para os testes. `ship.throttle` é o que o jogador pede e `ship.pace` é o ritmo do momento: sobe no máximo `RAMP` ordens de grandeza por segundo e desce na hora. `follow` baixa o acelerador até o limite da assistência; sem isso, ele ficaria alto e escondido, e a nave seria arremessada ao sair do limite. **Qualquer limite novo de velocidade precisa passar por `cap`, em `ship.js`.** `js/ui/speed-bar.js` desenha a régua, com 6 ordens de grandeza à vista (`SPAN`), e nunca salta para o ponto clicado.

`hold` (em `ship.js`) mantém a nave fora de horizontes e superfícies, seja qual for a âncora. `engine.star` é a estrela mais próxima e vale para o voo; `engine.sight` é a que domina a vista e serve só aos textos.

`gapTo` (`js/ui/hud.js`) dá a distância que falta, usada ao lado do objeto, na agulha e na ficha.

## Alta velocidade

`js/render/warp.js` transforma em riscos só os objetos próximos que estão passando pela nave e abre o campo de visão. A intensidade depende de quantos vizinhos a nave cruza por segundo, não do valor da velocidade: por isso funciona entre estrelas e entre galáxias. Quem ativa "reduzir movimento" no sistema não vê o efeito.

- **Quem risca:** `closeBy` (`js/core/rank.js`) dá o alcance. Entra o que a nave alcança em 0,6 segundo (`PASSING`), até o limite de uma fração dos objetos à vista, para o fundo ficar parado em qualquer velocidade: 16% das estrelas, 2,5% das galáxias e 1% das nebulosas. Esses três números estão em `Warp.draw`.
- **Galáxias e nebulosas grandes no céu:** o passe `STRETCH` estica só a área que cada uma cobre, até seis por vez, e apenas enquanto a nave passa por elas.
- **Shaders:** os riscos reaproveitam os dos pontos; ao mudar um deles, mantenha as linhas de `gl_Position` e `gl_PointSize` no mesmo formato.

## O interior das galáxias

Ao entrar em uma galáxia, o brilho das outras some aos poucos (`others`, em `js/render/galaxies.js`): ficam só a galáxia da nave, a que a envolve e a selecionada. No halo, fora do disco, as outras continuam visíveis. Acima do plano, as estrelas do halo têm uma cota própria e um realce (`veil`, em `js/render/stars.js`), para o céu não ficar vazio; no plano nada muda, por causa das constelações.

O número de estrelas declarado na ficha é exato: a Via Láctea tem 200.000.000.000 e cada uma tem número, lugar e ficha próprios. Como nenhum computador guarda ou desenha tudo isso, o censo (`js/stellar/census.js`) funciona por demanda:

1. A galáxia é uma caixa com N estrelas. A caixa mostra as suas 24 mais brilhantes e reparte as demais entre oito caixas menores, na proporção da densidade de braços, disco e bojo. A soma nunca muda, e o sorteio é sempre o mesmo.
2. A nave abre primeiro as caixas que podem conter as estrelas mais brilhantes vistas dali, examinando até 68 mil estrelas. As caixas em volta da nave abrem sempre, até a última: sem isso, uma anã vermelha sumiria com os planetas dela quando a nave estivesse ao lado. Galáxias pequenas, como Segue 1 (1.562 estrelas), aparecem inteiras.
3. O identificador é `galáxia*número`, e `byNumber(n)` encontra qualquer estrela descendo a árvore. `npm test` confere a conservação da soma e enumera Segue 1 por completo.

4. **Corte por brilho** (`js/render/stars.js`): cada estrela aparece conforme o próprio brilho visto da nave, comparado ao menor brilho que o censo garante ali (`faint`). Sem esse corte, as caixas abertas aparecem como cubos de estrelas em volta da nave. A referência de brilho vem de `ranked` (`js/core/rank.js`), que nunca devolve infinito: até a 0.18.0, um céu ainda vazio ao entrar em uma galáxia gerava um número inválido, e todas as estrelas sumiam.

**Densidade** (`js/stellar/density.js`). O disco segue os braços que o shader pinta, e `spheroid` cuida do miolo:

- **Quantas:** `coreShare` põe no esferoide de 20% (espiral sem bojo) a 90% das estrelas, e pelo menos 35% nas irregulares. Elípticas são só esferoide.
- **Como:** gaussianas cada vez menores, até 0,005 parsec do buraco negro, cuja soma cai com expoente próximo de -1,7.
- **Aglomerado nuclear:** uma segunda escada, de expoente -1,8, somada à do bojo. A meta (`PACKED`) é de 10 milhões de estrelas por parsec cúbico, em média, na esfera de 1 parsec de diâmetro, em toda galáxia com mais de 1 bilhão de estrelas. As menores não têm estrelas para isso: `nuclearCount` limita o parsec central a 0,5% do total, e o aglomerado inteiro nunca passa de um décimo. `StarField.ease` reduz o brilho de cada ponto onde ele ocupa poucos pixels, para não virar uma mancha branca.
- **Antes:** Até a 0.19 havia um platô entre 50 e 1.500 anos-luz do centro da Via Láctea, e o miolo parecia uniforme.
- **À vista:** `crowd` multiplica por até 2,6 a cota de estrelas examinadas no miolo e a reduz na periferia; na altura do Sol vale 1. A exposição (`ref`, em `stars.js`) só considera o que brilha: com buracos negros na conta, um céu de poucas estrelas virava bolhas brancas.
- **Aproveitamento da cota:** `Node.peak` é o brilho exato da estrela mais brilhante da caixa, calculado sem abri-la. `slip` dá folga só às caixas próximas do Sol, onde as sorteadas são empurradas; aplicada à galáxia inteira, ela deixava o centro da Via Láctea quase vazio.
- **As que não se distinguem:** `swarm` e `swarmFrag` pintam um clarão granulado em volta do centro. Como a densidade cai com r^-1,8, a luz somada em uma direção depende só do ângulo até o centro. O céu curvado junto do buraco negro usa os mesmos grãos (`SWARM`). Os grãos não são estrelas do censo e não podem ser selecionados.
- **Sem engasgos:** `Census.hunt` procura as estrelas em fatias de 4 ms por quadro, e `StarField.build` preenche um segundo jogo de vetores, que entra na tela de uma vez.
- **Nebulosas:** usam `cloudBulge`, o bojo antigo, para continuarem no mesmo lugar.

A 0.20 e a 0.21 mudaram o lugar e o tipo das estrelas sorteadas do disco velho e do bojo. Galáxias, preços, estrelas reais, jovens e do halo, nebulosas e, fora das elípticas, buracos negros estelares não mudaram. `ship.load` ignora o corpo salvo se ele agora estiver em outro lugar.

**Populações.** Disco jovem, disco velho e bojo somam o total da ficha. Depois do último número, para não mudar nenhuma estrela existente, vêm:

- **Halo** (`haloCount`): 1% a mais nas espirais, com estrelas antigas e pobres em metais, até cerca de 5 raios da galáxia. A designação leva `H/`, e elas aparecem mesmo com a nave fora do disco (`haloness`).
- **Aglomerados das nebulosas** (`js/stellar/nursery.js`): até 440 estrelas nascidas com cada nebulosa, a anã branca de uma planetária, a Wolf-Rayet de uma bolha. As que acendem o gás no desenho são estrelas reais do censo. A designação leva `N/`, e cada nebulosa reserva 512 números.

Elípticas são sorteadas em um cubo, que `round` (`density.js`) transforma em elipsoide de borda rala.

**Composição** (`chemistry`, em `star.js`): o hidrogênio gasto sai da energia emitida até hoje (`burnt`). Abaixo de 0,35 sol a estrela se mistura por inteiro, e núcleo e atmosfera são iguais; nas outras, os elementos novos ficam no núcleo. `metalDrift` tira metais das estrelas velhas do disco, e `within` impede que uma estrela seja mais velha que a galáxia. Nada disso muda número, nome ou lugar. Licença: estrelas em pré-sequência principal (`settling`) já aparecem com o brilho e o tamanho finais, e a ficha avisa.

Massa e idade seguem a função de massa de Kroupa. `evolution.js` transforma as duas em fase, luminosidade, raio e temperatura com receitas aproximadas. Buracos negros estelares e companheiras de estrelas duplas não entram na conta: veja a seção a seguir.

## Bússola Cósmica

É a única busca do jogo. Junta o banco de objetos reais, de qualquer lugar, e o que é gerado em volta da nave.

- **Tipos e filtros** (`js/compass/kinds.js`): `KINDS` descreve cada tipo com filtros, ordens, nomes e cartão. Para criar um filtro, basta acrescentá-lo ali: o painel se monta sozinho. `pure` marca o teste que só olha o estado da estrela (`s.s`) e serve à poda; `deep`, o que precisa montar o sistema, a parte cara (cerca de 0,3 ms).
- **Varredura** (`js/compass/scan.js`): `nearby` percorre o censo com uma fila de prioridade, da caixa mais próxima à mais distante. Por isso tudo até `until` já foi visto, e a linha de estado pode dizer até onde a busca está completa. `Search.advance(ms)` trabalha em fatias e para em `page` (200 achados), `time` (8 s) ou `done`.
- **Poda** (`bound`): para filtros `pure`, calcula a partir de qual posição na população nenhuma estrela serve, e descarta caixas inteiras. Os testes comparam o resultado com a varredura sem poda.
- **Raio** (`RADII`): em anos-luz, até 1.000; em milhões de anos-luz para galáxias e supermassivos (`scaleOf`). Nebulosas são procuradas na galáxia inteira. O buraco negro central fora do raio vem à parte, em `core`.
- **Processo paralelo** (`js/compass/worker.js`): a página envia `{ turn, q }` e recebe relatórios só com texto e números. Cada consulta tem um número, e resposta de consulta velha é ignorada. Se o navegador recusar o processo, `Seeker` (`js/ui/compass.js`) roda a mesma busca em fatias de 5 ms por quadro. O processo tem o próprio censo, e não disputa com o do desenho.
- **Movimento:** `act.moving()` diz se há viagem automática ou velocidade. O painel fica `inert` e a busca é cancelada; 300 ms depois de parar, ela se refaz. A pé, a nave conta como parada. Orbitar com o mouse muda a nave de lugar sem velocidade: o deslocamento é conferido a cada 0,5 s.
- **Lista:** os cartões são reaproveitados pelo id, para as fotos não piscarem enquanto os resultados chegam. `js/ui/album.js` pinta as miniaturas e serve também às Propriedades.

## Estrelas duplas e buracos negros estelares

Nada disto muda o número, o nome ou o lugar de uma estrela que já existia.

- **Companheiras** (`js/stellar/binary.js`): `pairOf(estrela)` devolve o par ou `null`. O sorteio (`mate`) usa a semente da estrela e fica fora da conta da ficha da galáxia. A é a estrela do censo e a mais brilhante; B tem o id de A mais `:b`. O par guarda `d` (vetor de A até B) e `bary` (de A até o baricentro), em anos-luz.
- **Sistemas enormes são de estrela única** (`scale`), para continuarem como eram.
- **Anfitriões** (`hostsOf`, em `js/planet/system.js`): um par tem três, A, B e AB. Cada corpo guarda o seu em `b.h`, e o estado da estrela que o aquece em `b.sun`: use `b.sun`, e não `b.star.s`, em qualquer conta de luz ou de clima. As faixas de órbita estável são as de Holman e Wiegert (1999).
- **Luz:** a temperatura soma a luz das duas estrelas, mas o desenho ilumina cada mundo só pela mais brilhante do seu anfitrião.
- **Buracos negros:** cerca de um para cada 2 mil estrelas (`holeCount`), em uma árvore própria do censo (`holes`), com id `galáxia*x123` e designação `BHC X/…`. Como não brilham, são procurados por distância (`look(..., close)`), e não por brilho. A massa sai da estrela original e da metalicidade.
- **Disco:** só existe quando a companheira transborda o lóbulo de Roche ou sopra um vento forte (`feeding`).
- **Lente** (`js/render/hole.js`): um passe sobre a cena pronta segue cada raio pela métrica de Schwarzschild e lê a imagem no ponto do céu de onde ele veio. O que está fora da tela é espelhado. Objetos entre a nave e o buraco também são curvados, o que não se nota porque nada cabe ali.
- **Planetas de buracos negros:** em 9% dos solitários. A claridade que os deixa visíveis no voo é licença poética, e a foto da ficha usa luz artificial.
- **Reais:** `js/data/binaries.js` traz 12 buracos negros e 20 pares.

## Fotos e miniaturas

`js/render/studio.js` fotografa os objetos para a ficha, a Bússola Cósmica e o contrato, com os shaders do voo.

- **Sem esperar a placa:** `readLater` (`gpu.js`) pede os pixels e os entrega alguns quadros depois. Uma leitura direta obrigaria a placa a terminar antes tudo o que estava na fila, e cada miniatura congelava o jogo. A versão assíncrona do Three.js também espera, por causa de uma consulta que faz antes; `npm test` recusa as duas.
- **Folha:** até 16 miniaturas do mesmo tamanho dividem um alvo e são lidas de uma vez (`Studio.cell`). `thumb` devolve falso enquanto a foto não chega: quem pede chama de novo em outro quadro.
- **Tamanho do alvo:** `Studio.target` cria um alvo do tamanho exato do canvas. Ler além dos limites de um alvo devolve pixels pretos sem acusar erro: era o que apagava as miniaturas da Bússola depois que uma ficha era aberta.
- **Foto ou miniatura:** acima de 200 pixels de largura (`isPhoto`) o desenho ganha detalhe. A foto de um planeta sai primeiro com o mapa de 256 pontos e fica nítida quando o de 1024 termina, em fatias.
- **Álbum:** as imagens prontas ficam guardadas (12 fotos e 400 miniaturas), e uma lista refeita as recupera na hora. Uma imagem toda preta é tratada como falha: o jogo tenta de novo e não a guarda.

## Nomes das estrelas geradas

`js/stellar/names.js` dá a cada estrela uma designação como `HZS KQ4827-M7B3`:

- **Sigla:** o levantamento, conforme o tipo da estrela (`RDS` anãs vermelhas, `HZS` parecidas com o Sol, `OBA` quentes, `RGC` gigantes, `SGC` supergigantes, `WD`, `WR`, `PSR` e outras). HD, TOI e Kepler ficaram de fora porque pertencem a estrelas reais.
- **Código:** o número da estrela embaralhado por uma conta reversível. É único na galáxia, tem só o comprimento de que ela precisa e funciona na busca da Bússola Cósmica.

O identificador salvo continua sendo `galáxia*número`; o nome é só apresentação.

## Estrelas reais

São cerca de mil, em `js/data/stars-catalog.js` e `js/data/stars-famous.js`:

- O catálogo é **gerado** por `tools/build_stars.py` a partir do [HYG Database v4.1](https://github.com/astronexus/HYG-Database) e mantém a licença CC BY-SA 4.0 da fonte: estrelas com nome próprio, vizinhas a menos de 20 anos-luz, as mais brilhantes do céu e as 27 da bandeira do Brasil.
- A curadoria traz medidas da literatura e objetos fora do HYG: hipergigantes, Wolf-Rayet, pulsares, magnetares, estrelas S de Sagittarius A* e estrelas de outras galáxias.

A menos de 25 anos-luz do Sol só existem estrelas reais, e nenhuma sorteada é mais brilhante que a magnitude 3,3 vista da Terra. Por isso as constelações aparecem com o desenho certo.

Pulsares e magnetares acrescentados depois levam `late: true` e ocupam os últimos números do censo, no lugar de estrelas sorteadas. Assim, nenhuma outra estrela muda de número, lugar ou nome. Faça o mesmo com qualquer estrela real nova.

## Sistemas estelares, planetas, luas e asteroides

- **Sistema Solar** (`js/data/solar-system.js` e `solar-moons.js`): 145 corpos. Os planetas estão na posição do dia em que a página foi aberta; nos corpos menores ela é aproximada.
- **Exoplanetas** (`js/data/exoplanets.js`): 948 planetas de 407 sistemas, gerados por `tools/build_exoplanets.py` a partir do [Open Exoplanet Catalogue](https://github.com/OpenExoplanetCatalogue/open_exoplanet_catalogue) (MIT). `planet-notes.js` traz a curadoria dos célebres. Órbita, massa e raio são medidos quando a ficha não diz "estimado"; aparência, atmosfera e clima são hipóteses do modelo.
- **Estrela real sem planeta conhecido** não ganha planetas inventados.
- **Sorteados** (`js/planet/system.js`): cerca de 90% das estrelas têm sistema. Entre as que mais se veem no céu, gigantes e massivas, são de 70% a 85%, por licença poética (`CHANCE`): é a chance delas que o jogador percebe ao voar, e `npm test` a confere. Tipo e metalicidade da estrela, linha do gelo, luz recebida e gravidade decidem o que se forma, quem segura atmosfera e que classe resulta (`physics.js`). O sorteio usa a semente da estrela e não toca no RNG do censo.
- **Cometas** (`comets`): de um a cinco por anfitrião com órbitas externas, com sorteio próprio, feito depois de todos os outros. Nenhum corpo anterior à 0.28 mudou: `tests/compass.test.js` guarda a impressão digital de 59.250 deles.
- **Sistemas enormes** (`scale`): cerca de um em cada quatro, com 9 a 20 planetas pedidos, luas em maior número e até cinco cinturões. O sorteio é à parte. O passo entre as órbitas respeita o raio de Hill mútuo, e os vãos extras recebem os cinturões. O desenho aceita até 400 corpos (`DOTS`, em `js/render/planets.js`).
- **Coesão** (`weather` em `physics.js`): estrela → idade do corpo → luz → ar → mar → pressão → temperatura → classe → vida, sempre nessa ordem. `AGES` guarda as idades mínimas (crosta 0,004 na zona amena, oceano de magma perto da estrela 0,1, ar 0,6, mar 1, micróbios 1,5 e florestas 3,8 bilhões de anos), `delay` diz quanto tempo depois da estrela cada tipo de corpo nasce, e `habitable` calcula a zona habitável de Kopparapu et al. (2014). Na zona, a pressão de gás carbônico é calculada para chegar à temperatura, como faz o ciclo do carbono. `tests/coherence.js` lista as contradições proibidas; ao criar uma classe, acrescente ali as regras dela.
- **Órbitas** (`nearestStable`): um planeta nasce a pelo menos 4 raios de Hill mútuos do vizinho de dentro e fora do limite de Roche da estrela; se o sorteio o põe mais perto, a órbita é empurrada para fora antes de o clima ser calculado. Luas ficam entre o limite de Roche e o de fuga (Domingos et al., 2006), e nenhum gigante passa de 2% da massa da estrela.
- **Raio e interior:** abaixo de 0,07 Terra a densidade dos sólidos é constante (`solidRadius`), porque a gravidade quase não os comprime. `balance` acerta a composição sorteada para fechar com a densidade; corpos de menos de cerca de 200 km podem ter vãos.
- **Vida** (`lifeOdds`, em `physics.js`): a chance depende do calor, da pressão, da estrela (as erupções das anãs vermelhas e o ultravioleta das quentes atrapalham) e da idade, de 1,5 a 4 bilhões de anos para micróbios e de 3,8 a 9 para vida complexa. Os números são generosos de propósito: a frequência real é desconhecida, e o jogo quer vida abundante. Medido em 12 mil estrelas: 36% dos mundos com continentes têm plantas, e 56% dos que passam de 7 bilhões de anos.
  - `bio` 2 é vida complexa em terra firme e pinta a vegetação. `deep` marca a complexa só no oceano, com `bio` 1. Oxigênio respirável só existe com `bio` 2, também nos exoplanetas reais, em que a ficha avisa que é suposição.
  - `bio0` é a vida pela regra antiga, até a 0.25.0. `lookOf` gasta os sorteios por ela, para nenhum relevo nem cor mudar, e a vida nova nunca é menor que a antiga. **Não troque `bio0` por `bio` ali.**
  - A área verde é a mesma conta em dois lugares: `solidFrag` (cor) e `makeGround.green` (grama). Quem mudar uma muda a outra.
- **Balanço de energia** (`physics.js`): `equilibrium` dá a temperatura sem ar, sempre com o mesmo albedo da ficha, e `innerHeat` soma o calor interno. `holdsAir` (linha costeira cósmica) decide quem segura gases: `molten` só existe com vapor primordial (Hamano et al., 2013), a exceção aos 0,6 bilhão de anos, e um mundo de água que perde o vapor vira rocha. `co2Frost` limita o gás carbônico, `rockVapor` dá a pressão do ar de um mundo de lava, `MELT` (1.350 K) é a fusão da rocha e `DUST` (1.300 K, em `system.js`) apaga cinturões e luas pequenas. Sorteios novos em `weather` usam um gerador à parte, para não mudar os outros planetas do sistema. Duas licenças: as frestas nas nuvens dos mundos derretidos, e gigantes gasosos jovens e distantes, que ficam frios embora na natureza ainda brilhassem com calor próprio.
- **Cores e anéis** (`tones.js`, `rings.js`): cada tom exótico traz nome e causa, que a ficha mostra. Mundos reais só usam as cores clássicas. O tamanho dos anéis sai do limite de Roche, e a matéria, da luz: gelo longe da estrela, rocha perto dela.
- **Nomes:** planeta `HZS KQ4827-M7B3 b`, lua `… b II`, asteroide `A/QX214`, planeta anão `D/QX214`.
- **Precisão:** a posição de um corpo é a da estrela mais um vetor local `d` (`position.js`), o que dá centímetros a qualquer distância da Terra. O id é `estrela/corpo`, ou `estrela/planeta-lua`.
- **Desenho** (`js/render/planets.js`, `glsl-planet.js`): a placa de vídeo assa a superfície em mapas de 256 a 2048 pontos, em fatias. A esfera recebe relevo, oceano com reflexo, nuvens que giram à parte, atmosfera com espalhamento de luz, anéis com sombra mútua e eclipses. Corpos irregulares são formas 3D deformadas, sem mapa.
- **Órbitas paradas:** os corpos não andam durante a sessão. A rotação aparece 60 vezes mais rápida e desacelera até o ritmo real perto do chão (`js/planet/spin.js`).
- **Licença poética:** as atmosferas são mais espessas que na realidade, e a exposição se ajusta para que Netuno não fique escuro.

Os mapas vêm do [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) (NASA/JPL-Caltech/USGS, sem direitos autorais), do [three-globe](https://github.com/vasturiano/three-globe) (Terra, MIT) e dos exemplos do [Three.js](https://github.com/mrdoob/three.js) (Lua, MIT). Onde o mapa oficial tem falhas ou é fictício (luas de Saturno e de Urano, Plutão), o corpo é gerado com as suas feições conhecidas.

## Terreno e pouso

Vale para todo corpo com superfície, com ou sem ar, redondo ou irregular (`landable`, em `js/planet/ground.js`). Nos gigantes gasosos não há chão: a nave flutua (veja "Gigantes gasosos").

- **Relevo** (`ground.js`): `height` repete no processador a função `height` de `glsl-planet.js`. `Math.fround` imita os 32 bits da placa; sem isso, o sorteio diverge. **Quem mudar uma precisa mudar a outra.** `detail` acrescenta o que é menor que o mapa: ruído e crateras em grades de 2^k metros. Nada disso usa o gerador de sorteios do universo.
- **Blocos** (`chunk.js`): um cubo inflado em esfera, com cada face dividida em quatro até a escala de metros. Todo bloco tem 32 × 32 quadrados e uma saia que esconde frestas.
- **Sem salto nem emenda:** cada vértice guarda também a posição que teria no bloco maior (`low`), e o shader desliza entre as duas conforme a distância. A partir do nível `WIDE`, o relevo do mapa é interpolado de uma grade fixa, para ficar rápido.
- **Sem travar** (`terrain-worker.js`): os blocos são calculados em processos paralelos. `terrain.js` pede os mais próximos primeiro e limita quantos entram por quadro.
- **Desenho** (`terrain.js`, `glsl-terrain.js`): o chão é desenhado à parte, com profundidade logarítmica e suavização de bordas, e colocado no lugar da esfera. A troca acontece entre 0,85 e 0,5 raio de altitude, ou bem mais perto se houver anéis. A cor sai dos mesmos mapas da esfera.
- **Grão do solo** (`grain`, em `glsl-terrain.js`): manchas menores que os triângulos, só na luz e na cor. Usam a posição local (`vL`), que se repete a cada 1.024 metros. Do alto, a repetição vira uma trama. Na Terra (`uReal`), as manchas de 32 metros ou mais usam a posição no planeta (`vB`), girada por `TURN`. Os outros mundos ainda usam só a posição local.
- **Colisão:** `Terrain.probe` mede os mesmos triângulos que estão na tela, com a mesma transição. `Ship.touch` faz a nave deslizar sobre eles, com os olhos do piloto a `EYE` metros: 12,8, a altura da ponte sobre o chão. No mar, a nave flutua com eles a `AFLOAT` metros.
- **Velocidade:** `groundCap` e `sinkRate`, em `throttle.js`, trabalham em metros por segundo.
- **Rotação:** `Planets.turn` gira a nave junto com o mundo (`Ship.carry`), para o chão não correr embaixo dela.
- **Save:** `ground` guarda posição e orientação no referencial do corpo. `ground.head`, o rumo da nave pousada, também é opcional: sem ele, vale a direção em que o piloto olhava. Saves antigos continuam valendo. Ao abrir, a nave pousada espera até 10 segundos pelo terreno.

### Ar, céu e mar

- **Uma conta só** (`glsl-air.js`): `airTo` soma a luz espalhada ao longo de um raio. `planetFrag` (esfera), `terrainFrag` (chão) e `coverFrag` (céu) usam a mesma função, e por isso não há salto na descida. Quem mudar a cor do ar muda os três.
- **Quem desenha o quê:** o chão aplica o ar em cada ponto dele. `coverFrag` pinta o céu onde não há chão, mas só com o terreno opaco. Enquanto ele aparece aos poucos, o ar é o da esfera. Depois, `uGone` deixa na esfera só os anéis.
- **Poente:** o ozônio (parcela de `od`) tira o verde, e uma parcela de luz já espalhada mais de uma vez mantém o azul depois que o Sol se põe. `dust` (Marte e desertos) deixa azulado o clarão em volta da estrela.
- **Nuvens de longe** (`DECK`): uma casca fina com o mapa de nuvens do planeta, na altura `uDeckH`. Nos mundos de nuvens separadas há outra, mais alta (`uHighH`), para os véus de gelo (`cirrus`). Perto da nave, o volume a substitui (veja "Nuvens, ondas e tempo"). O ruído completa o que é menor que o mapa. `Planets.winds` guarda o giro delas, que perto do chão cai para um vento de 15 m/s.
- **Olho:** `uGain` clareia a cena perto do chão. `Planets.dazzle` apaga as estrelas de dia, por `Engine.light`, e `Planets.through` avermelha a estrela no poente (`uAir`).
- **Brilho (bloom):** em `engine.js`, ele entra aos poucos, de 0,45 a 0,95 de luz. Com o limite seco que o Three.js traz de fábrica (`smoothWidth` de 0,01), todo degradê claro do céu ganha uma mancha de borda dura.
- **Mar:** `makeGround` devolve `sea` (nível, em metros) e `calm` (o detalhe diminui perto dele). A malha para no nível do mar, e o atributo `wet` guarda a profundidade. De perto, a margem sai dele; de longe, do mapa. Onde a água está congelada, anda-se sobre ela (`Terrain.open`). A foto da Terra não traz o gelo do mar: `solidFrag` o pinta no Ártico e em volta da Antártida.
- **Terra:** a altitude está no azul de `earth-extra.jpg`, em raiz quadrada: 0,15 é o nível do mar, e 0,95, o topo do Everest. Ela declara `crater: 0`: um corpo de `LOOKS` sem `crater` recebe o padrão de 0,5, quase o da Lua, e `detail` abre crateras no chão.
- **Cuidado:** uma crase em um comentário dentro do GLSL fecha o texto do shader. Os testes "ar" e "nuvens e mar" pegam isso. As rochas irregulares têm material próprio (`Terrain.rock`), sem os números do ar: ao mexer em `Terrain.update`, teste também Fobos.

### Nuvens, ondas e tempo

- **Camada** (`layerOf`, em `js/planet/weather.js`): base, topo, alcance e densidade das nuvens de cada mundo. Há quatro tipos: `BROKEN` (soltas), `FULL` (cobrem tudo), `GAS` (gigantes) e `THIN` (véus de Marte e dos desertos).
- **Três alturas** (`skies`, em `glsl-planet.js`), só nos mundos `BROKEN`: baixas, médias e altas saem em uma terceira textura do mapa (`uT2`, canais r, g e b), e o alfa de `uT0` guarda as baixas e médias somadas. Os grandes sistemas só mudam a chance de haver nuvem. Quem decide o lugar de cada uma é um ruído bem menor que um continente, e por isso nenhuma região fica vazia nem fechada. `even` corrige o ruído somado, que se acumula perto de 0,5.
  - Em `puff`, as baixas ocupam o fundo da camada, as médias uma faixa no meio, e só onde chove (`w.g`) a nuvem sobe até o topo.
  - As altas nunca têm volume. `coverFrag` as desenha quando a nave está embaixo delas, e `cloudFrag` quando está em cima, porque aí elas ficam na frente das outras.
  - **Cuidado:** em `cloudFrag`, a chamada de `cirrus` fica fora de qualquer `if`. Dentro de um, o compilador do Direct3D cai, e o jogo perde o WebGL. Um teste confere isso.
- **Desenho** (`js/render/clouds.js`, `glsl-clouds.js`), a cada quadro: `weatherFrag` desenha um mapa do tempo em volta da nave, a partir do mapa de nuvens do planeta; `cloudFrag` percorre o volume com metade dos pontos; `resolveFrag` soma os quadros anteriores, reposicionados; `coverFrag` põe o resultado na cena conforme a distância, para as montanhas não ganharem halo.
- **Troca:** `uVol` (altitude) e `uRng` (distância) passam da casca fina para o volume aos poucos. Os dois leem o mesmo mapa, e por isso nenhuma nuvem muda de lugar.
- **Precisão:** o ruído se repete, e a parte inteira das coordenadas sai no processador, em 64 bits. Na placa, a posição de um planeta inteiro não cabe em 32 bits.
- **Ondas** (`js/planet/waves.js`): uma soma de ondas que se repete a cada 1.024 metros sem emenda. A malha, o brilho da água e a nave (`Terrain.probe`) usam a mesma lista. `Terrain.tide` a refaz a cada quadro e enche o mar nas tempestades.
- **Tempo** (`js/render/storm.js`): `weatherOf` diz o que cai em cada mundo. A chuva vem do mapa do tempo, lido da placa sem esperar por ela (`Clouds.read`). As gotas são sempre as mesmas 16 mil, repetidas em três cubos em volta da nave. A névoa da chuva é `mist`, em `glsl-air.js`.
- **Sem sorteio do universo:** gotas e raios usam `Math.random`. Nada disso muda os mundos nem o save.
- **Borda do horizonte:** um ponto que mistura chão e céu recebe as nuvens de trás só na parte de céu. Sem isso, sobra um fio claro.

### Gigantes gasosos

- `Terrain` funciona sem malha: `spec.gas` guarda até onde a nave desce (`floor`) e onde ela flutua (`rest`), calculados por `hoverOf`.
- `gasFloor`, em `coverFrag`, pinta o piso opaco com o mapa do planeta. Ao longe, ele sobe até a altura média das nuvens e se desfaz no céu.
- `moorable`, em `js/flight/ship.js`, diz onde `T` funciona, com ou sem chão.

### Pedras, cascalho e grama

- **Lugar** (`js/planet/stones.js`): sorteio próprio, semeado pelo corpo e pelo bloco do terreno, sem tocar no gerador do universo. `TIERS` separa as pedras em três faixas de tamanho, cada uma presa a um nível dos blocos: as grandes moram em blocos maiores e aparecem de mais longe. Todos os sorteios de uma pedra vêm antes de qualquer recusa.
- **Custo:** `scatter` decide pela malha pronta do bloco e só calcula o ponto exato, que é caro, das pedras que ficam.
- **Forma:** uma esfera cortada por doze planos. `stoneAt` repete no processador o `SHAPE` de `glsl-scatter.js`. **Quem mudar um precisa mudar o outro**, ou o jogador pisará fora da pedra que vê.
- **Cascalho e grama:** sorteados pela placa (`gl_InstanceID`) sobre `field`, uma textura com a malha do bloco. O quarto número guarda a grama na parte inteira e o cascalho na fração. Na Terra, que não tem `bio`, o shader procura o verde da foto.
- **Luz** (`glsl-scatter.js`): os shaders do chão são reaproveitados com `#define OBJ`, e `//@object` recebe a forma e a cor de cada coisa. As pedras não trazem inclinação no vértice (`vN` é zero): quem mexer no shader do chão não pode normalizar `vN` sem testar.
- **Sombras** (`Scatter.shadows`): dois mapas em volta da câmera, de 26 e 230 metros. Só pedras, nave e veículo projetam.
- **Nas rochas**, cada vértice de pedra refaz a sombra do relevo. Por isso `LEAST` corta ali as menores que 2,2 pixels, e `inView`, as que estão fora da tela.
- **Aquecimento:** `rehearse` desenha uma de cada em um alvo igual ao do jogo. Compilar não basta: o driver deixa parte do trabalho para o primeiro desenho.

Três cuidados, todos por erros que já aconteceram e que o Direct3D não perdoa:

- Um `//` seguido de código na mesma linha do GLSL apaga o resto da linha. O teste "shaders" pega isso.
- Comparar o mapa de sombra no shader de vértice derruba o driver. A comparação fica no pixel.
- O mapa de sombra precisa existir desde o começo (`initRenderTarget`). Sem ele, a placa recusa o desenho do chão inteiro.

### Fora da nave

- **Passeio** (`js/flight/outing.js`): a pé e no veículo, em metros e no referencial do corpo, que gira. Não depende de Three.js nem do DOM. `Ship.view` transforma o resultado em câmera, e por isso o resto do motor não muda.
- **Chão** (`Terrain.stand`): o mesmo da colisão da nave, com o topo das pedras por cima.
- **Gravidade** (`pull`): a do corpo, com um mínimo de 0,8 m/s². Sem ele, um passo em Fobos poria o jogador em órbita.
- **Pouso** (`Ship.seek`): abaixo de 140 metros, compara até 41 lugares em volta, três por quadro, e desliza para o melhor. Em chão ruim, vai até 89. Cada lugar é medido com a planta inteira da nave: os pés (`LEGS`) e a barriga (`KEEL`).
- **Alturas** (`plumb`): sempre na vertical da nave. Em um asteroide, cada ponto do chão tem a sua, e uma medida só erraria por metros.
- **Medidas** (`js/flight/hull.js`): tudo o que o jogo sabe do tamanho da nave e do veículo, em contas puras. `settle` acha a inclinação da nave e o curso de cada perna, e nunca deixa o relevo furar o casco. Quem trocar um modelo começa por aqui.
- **Modelos** (`js/render/models.js`): lê os GLB sem biblioteca e junta cada um em uma malha só, com uma chamada de desenho. Cada vértice guarda o número da sua peça (`aPart`), e `uPose` e `uMove` movem pernas, rampa e rodas. `LOOK` dá o brilho e a luz de cada material pelo nome. `tests/surface.test.js` confere se as peças esperadas estão no arquivo.
- **Carregamento:** os modelos entram no ensaio (`warmup.js`), que espera por eles até 15 segundos. Se faltarem, o jogo segue sem desenhá-los e tenta de novo.
- **Save:** `ground.out` é opcional. Uma versão antiga do jogo o ignora e abre com a nave pousada.

### Corpos irregulares

- **Forma** (`js/planet/rock.js`): `rock` repete no processador a função `rock` de `glsl-planet.js` (bloco `ROCK`), que desenha o corpo visto do espaço. **Quem mudar uma precisa mudar a outra.**
- **Altura:** o chão é a distância até a superfície, em cada direção, a partir de um ponto interno (`C`). Nos corpos de dois lóbulos, `C` fica no pescoço, de onde se veem os dois. Onde uma direção cruza a rocha mais de uma vez, vale o ponto de fora, e a reentrância fica preenchida. Isso é raro, menos no pescoço de corpos como Churyumov–Gerasimenko e Hartley 2.
- **Detalhes finos:** as três primeiras oitavas formam a superfície, e o resto só a empurra para cima ou para baixo. É assim que a placa os sombreia de longe.
- **Pescoço:** lóbulos muito separados (`bilobe` acima de 0,7) ganham uma ligação entre eles. Sem ela, flutuariam soltos, tanto de longe quanto de perto.
- **Para cima** (`Terrain.rise`): no alto, o contrário da gravidade da forma inteira; perto do chão, quase de pé sobre o terreno em volta. A linha que sai do centro não serve em um corpo comprido.
- **Tamanho dos blocos:** perto de `C` o mesmo ângulo cobre menos chão. Por isso a distância que divide um bloco é multiplicada pela distância dele a `C`.
- **Luz** (`rockGroundFrag`): as contas de cor são as de `rockFrag`. A sombra que uma parte faz na outra é calculada por vértice; por ponto da tela, ela custava mais que todo o resto do chão.
- **Posição:** `Planets.update` mede cada corpo com `ship.vectorTo`. A soma pela estrela errava dezenas de quilômetros, mais que um asteroide inteiro.

Nos mundos redondos, só pedras, nave e veículo projetam sombras. O terreno não: uma encosta escurece conforme o ângulo da luz, mas não faz sombra no vale. Nas rochas, só as formas grandes projetam.

## Nebulosas, restos de supernova e supernovas

- **Reais:** 128 objetos em `js/data/nebulae.js`, com coordenadas e tamanhos do OpenNGC e distâncias da literatura. A distância de muitos deles ainda é incerta, sobretudo a das planetárias.
- **Formas medidas:** 41 nebulosas irregulares (`js/data/nebula-shapes.js`) foram medidas em imagens do [Digitized Sky Survey 2](https://archive.stsci.edu/dss/) por `tools/fit_nebulae.py` e guardadas como somas de gaussianas. A profundidade, que nenhuma imagem mostra, é inventada pelo modelo.
- **Modelos 3D:** planetárias, bolhas e a maioria dos restos de supernova são cascas com 16 parâmetros (`js/nebula/visual.js`), orientadas como a Terra as vê.
- **Geradas:** `js/nebula/catalog.js` calcula quantas cada galáxia tem pela formação estelar e pelo número de estrelas, até 32 mil. O sorteio é por índice, nos mesmos braços e bojo das estrelas, e não consome o RNG do censo. A menos de 6 mil anos-luz do Sol só há objetos reais.
- **Variedade:** os berçários, as nebulosas de reflexão e as escuras têm nove famílias de forma, e as cascas têm sete variações. A família e a paleta saem do lugar da nebulosa, para que as vizinhas sejam diferentes; `npm test` confere isso.
- **Poeira interestelar** (`js/nebula/dust.js`): cada nebulosa perde luz conforme a poeira entre ela e a nave, com um disco opaco no plano e uma névoa fina em toda parte. A mesma conta existe no shader dos pontos (`VEIL`): ao mudar uma, mude a outra. Para ver mais longe, aumente `CLEAR` e `HAZE`.
- **Detalhe por distância:** de longe, só uma mancha macia na cor do gás dominante; a forma surge entre 14 e 42 pixels de raio, e a paleta própria, no volume.
- **Espaço entre elas** (`Catalog.thin`): complexos ricos, vazios e distância mínima. As retiradas ficam em `absent`; as demais conservam número, nome e lugar. Cada galáxia mostra no máximo duas supernovas geradas.
- **Licença poética:** nebulosas de reflexão e bolhas são mais comuns que na natureza, e parte das cores imita as paletas de telescópio. Toda galáxia com mais de 1 milhão de estrelas tem ao menos uma supernova ativa, e até as anãs têm duas planetárias. As supernovas reais já se apagaram e aparecem no brilho máximo.
- **Desenho:** de longe, um ponto por nebulosa; acima de 17 pixels de raio, até sete volumes calculados por *raymarching* em resolução reduzida (`js/render/glsl-nebula.js`).

O DSS tem direitos reservados e termos de uso próprios. O repositório não contém as imagens, só os números medidos, mas vale consultar esses termos antes de um uso comercial.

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
