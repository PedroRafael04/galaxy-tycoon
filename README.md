<p align="center">
  <img src="docs/img/capa.jpg" alt="Tela de abertura do Galaxy Tycoon, com a Via Láctea girando ao fundo" width="100%">
</p>

<h1 align="center">Galaxy Tycoon</h1>

<p align="center">
  <b>O universo observável está à venda.</b><br>
  Voe até uma galáxia, avalie seus recursos, assine o contrato.
</p>

<p align="center">
  <img alt="Versão 0.29.0" src="https://img.shields.io/badge/vers%C3%A3o-0.29.0-a9e5c0?labelColor=0a1a14">
  <img alt="Three.js 0.170" src="https://img.shields.io/badge/three.js-0.170-a9e5c0?labelColor=0a1a14">
  <img alt="WebGL 2" src="https://img.shields.io/badge/WebGL-2-a9e5c0?labelColor=0a1a14">
  <img alt="Sem etapa de build" src="https://img.shields.io/badge/build-nenhum-a9e5c0?labelColor=0a1a14">
</p>

<p align="center">
  <a href="#novidades">Novidades</a> ·
  <a href="#pousar-e-explorar">Pousar e explorar</a> ·
  <a href="#vida">Vida</a> ·
  <a href="#planetas-e-luas">Planetas</a> ·
  <a href="#galáxias">Galáxias</a> ·
  <a href="#buracos-negros">Buracos negros</a> ·
  <a href="#estrelas">Estrelas</a> ·
  <a href="#nebulosas-e-supernovas">Nebulosas</a> ·
  <a href="#o-jogo-de-magnata">O jogo</a> ·
  <a href="#controles">Controles</a> ·
  <a href="#como-rodar">Como rodar</a>
</p>

Galaxy Tycoon é um jogo de magnata em escala cósmica, que roda no navegador. O voo é livre, sem telas de carregamento entre um lugar e outro: dá para levantar da grama de um planeta, deixar a galáxia dele para trás e chegar a um quasar a bilhões de anos-luz.

A volta também vale. Esta é uma descida só, no mesmo mundo e no mesmo lugar, do espaço até sair da nave:

| | |
|:-:|:-:|
| ![O planeta HZS QN6977-S4K2 i inteiro, visto do espaço](docs/img/descida-1-espaco.jpg)<br>**1.** O planeta visto do espaço | ![O mesmo planeta visto de 300 quilômetros, com o horizonte curvo](docs/img/descida-2-orbita.jpg)<br>**2.** A 300 quilômetros do chão |
| ![Nuvens densas com o chão verde aparecendo entre elas](docs/img/descida-3-nuvens.jpg)<br>**3.** Entre as nuvens, com o verde aparecendo embaixo | ![Campo de grama ao lado da nave pousada](docs/img/descida-4-chao.jpg)<br>**4.** Fora da nave, na grama |

## Novidades

| Versão | O que chegou |
|:-:|---|
| **0.29** | [Nave e veículo novos](#a-pé-e-de-veículo): uma nave de 60 metros, com seis pernas que se ajustam ao terreno e rampa na popa, e um veículo de seis rodas |
| **0.28** | [Bússola Cósmica](#bússola-cósmica) refeita: procura sete tipos de objeto, com filtros próprios, em volta da nave e no banco real, em qualquer galáxia. Os sistemas gerados ganharam cometas |
| **0.27** | [Notebooks](#como-rodar): o jogo não trava mais ao abrir a Bússola e os sistemas, e se recupera sozinho quando a placa de vídeo reinicia |
| **0.26** | [Vida](#vida) mais abundante, com plantas em todo mundo de ar respirável, e [nuvens em três camadas](#céu-e-nuvens), distribuídas por igual |
| **0.25** | [Exploração a pé e com veículo](#a-pé-e-de-veículo), com pedras e grama |
| **0.24** | [Mar com ondas](#mar-e-tempo), nuvens com volume, chuva, neve, raios e poeira, e a nave flutuando sobre os gigantes gasosos |
| **0.23** | Pouso em mundos com ar, com céu, pôr do sol e névoa próprios de cada um |
| **0.22** | [Pouso](#pousar) em mundos sem ar, de Mercúrio a asteroides de poucas centenas de metros |

## O universo

O universo tem 93 bilhões de anos-luz de diâmetro e cerca de 2 trilhões de galáxias. Todo ponto de luz no espaço intergaláctico é uma galáxia que se pode visitar e comprar, e cada uma tem estrelas, nebulosas, planetas e luas próprios. Quase tudo é gerado por algoritmo, sempre igual para todos os jogadores. O que existe de verdade no céu está no lugar certo:

| Banco de objetos reais | Quantidade |
|---|---:|
| Galáxias e quasares | 183 |
| Estrelas, incluindo 33 estrelas de nêutrons | 1.010 |
| Buracos negros estelares | 12 |
| Estrelas duplas, seis delas com planetas em volta das duas | 20 |
| Nebulosas, restos de supernova e supernovas | 128 |
| Corpos do Sistema Solar | 145 |
| Exoplanetas, em 407 sistemas | 948 |

Cada objeto tem uma ficha técnica com foto, desenhada na hora pelos mesmos shaders do voo. Dá para ver como ele é antes de decidir viajar até lá:

![Fichas da Galáxia do Sombrero, de Betelgeuse, de Saturno e de Europa, cada uma com a foto do objeto](docs/img/fichas.jpg)

## Pousar e explorar

Dá para pousar em todo planeta, planeta anão, lua, asteroide ou cometa que tenha superfície, com ou sem ar, real ou gerado, em qualquer galáxia. As montanhas e crateras são as mesmas que se veem do espaço, no mesmo lugar, e ganham detalhe conforme a nave se aproxima.

### Pousar

| | |
|:-:|:-:|
| ![Crateras de Mercúrio com o Sol baixo](docs/img/pouso-mercurio.jpg)<br>**Mercúrio**, com o Sol baixo | ![Júpiter visto do chão de Io](docs/img/pouso-io.jpg)<br>**Io**, com Júpiter no céu |
| ![Colinas do asteroide Itokawa](docs/img/pouso-itokawa.jpg)<br>**Itokawa**, um asteroide de 540 metros | ![Gigante gasoso visto de uma lua irregular](docs/img/pouso-lua-irregular.jpg)<br>Uma **lua irregular** gerada, com o planeta dela no céu |

- **Descida:** segure `W` em direção ao chão. A assistência reduz a velocidade até a nave parar no toque.
- **Pouso automático:** perto do mundo, `T` ou o botão **Pousar** leva a nave até o chão. No fim da descida, ela desvia para um lugar onde caiba inteira, plano e sem pedras grandes. As seis pernas se ajustam ao terreno. Mover-se cancela. Pousada, ela só gira a vista, `T` decola e `X` sai da nave.
- **Altitude:** o painel mostra os metros até o chão e a velocidade de descida.
- **Noite:** no lado escuro, a nave acende um farol.
- **Corpos irregulares:** também valem, de Haumea até Dimorfo, com menos de 200 metros de ponta a ponta.
- **Terra:** o relevo segue a altitude real, do nível do mar ao Everest, e as cidades se acendem à noite.
- **Salvamento:** quem sai do jogo pousado volta pousado, no mesmo ponto do mundo. Quem sai a pé ou no veículo volta a pé ou no veículo.

As fotos usadas nos mapas de Marte, da Lua, de Io, de Europa e de Ganimedes não trazem altitude. Nesses mundos, o relevo é deduzido do claro e do escuro da imagem.

### Céu e nuvens

![Céu de um mundo gerado visto do chão, com flocos de nuvens e véus finos acima deles](docs/img/nuvens-camadas-chao.jpg)

| | |
|:-:|:-:|
| ![Nuvens baixas e densas sobre o mar, com véus altos no céu](docs/img/nuvens-camadas.jpg)<br>**Camadas** vistas de cima: densas embaixo, véus no alto | ![Nuvens da Terra vistas de 30 quilômetros](docs/img/nuvens-terra.jpg)<br>Nuvens da **Terra**, a 30 quilômetros de altura |
| ![Pôr do sol em Marte](docs/img/pouso-marte.jpg)<br>**Marte**: o poente é azulado, como na vida real | ![Anéis vistos do chão de um mundo gelado](docs/img/pouso-aneis.jpg)<br>Um **mundo gerado com anéis**, visto do chão |

- **Céu:** a cor vem do ar de cada mundo: azul na Terra, cor de poeira em Marte, alaranjado sob as nuvens de Titã. Ele muda com a hora do dia, avermelha no poente, e as estrelas só aparecem quando escurece. As montanhas distantes somem na névoa.
- **Três camadas:** em mundos como a Terra, as nuvens baixas são densas e rasas, as médias formam bancos de flocos, e as altas são véus finos de gelo. Só as de tempestade atravessam todas.
- **Volume:** dá para passar por baixo, por dentro e por cima. Elas ficam nos mesmos lugares em que aparecem do espaço e fazem sombra no chão.
- **Distribuição:** nesses mundos, nenhum continente fica inteiro sem nuvens, nem inteiro coberto.

### Mar e tempo

| | |
|:-:|:-:|
| ![Mar com ondas ao pôr do sol](docs/img/mar-ondas.jpg)<br>**Mar** ao pôr do sol | ![Tempestade em alto-mar](docs/img/mar-tempestade.jpg)<br>**Tempestade** em alto-mar |
| ![Topo das nuvens de Júpiter](docs/img/nuvens-jupiter.jpg)<br>Flutuando sobre **Júpiter** | ![Nuvens de Saturno com os anéis no céu](docs/img/nuvens-saturno.jpg)<br>Flutuando sobre **Saturno**, com os anéis no céu |

- **Mar:** tem ondas, espuma e reflexo do céu. As ondas crescem nas tempestades, e a nave pousada balança com elas.
- **Tempo:** cada mundo tem o que o ar e a temperatura permitem, e o painel diz o que está caindo.
- **Gigantes gasosos:** não têm chão, mas a nave flutua no topo das nuvens. Desça com `W` ou use `T` (**Flutuar**). `T` de novo sobe.

| Onde | O que cai do céu |
|---|---|
| Terra | chuva, neve e raios |
| Titã | chuva de metano, em gotas lentas |
| Vênus | chuva ácida, que evapora antes de chegar ao chão |
| Marte e desertos | [tempestades de poeira](docs/img/poeira-marte.jpg) |
| Mundos de magma | cinzas |

### A pé e de veículo

Pousada a nave, `X` ou o botão **Sair** leva o jogador para fora, ao pé da rampa. O veículo espera ao lado.

![A nave de 60 metros pousada em Marte](docs/img/nave-marte.jpg)

| | |
|:-:|:-:|
| ![Popa da nave com a rampa baixada e o veículo ao lado](docs/img/rampa-marte.jpg)<br>A **rampa** baixada, com o veículo ao lado | ![Veículo entre pedras em Marte](docs/img/veiculo-marte.jpg)<br>Dirigindo em **Marte** |

![Nave pousada em Fobos](docs/img/pedras-fobos.jpg)

- **Nave:** tem 60 metros de comprimento, 39 de largura e 19 de altura. Dá para andar por baixo dela e subir a rampa até o porão.

- **A pé:** ande com `W` `A` `S` `D`, corra com `Shift` e pule com `Espaço`. O pulo segue a gravidade do mundo: na Lua, ele é mais alto e mais lento que na Terra.
- **Veículo:** chegue perto e aperte `X`. `W` e `S` aceleram e dão ré, `A` e `D` viram, `Espaço` freia, e a roda do mouse afasta a câmera. Ele sobe pedras baixas e bate nas altas.
- **Voltar:** junto da nave, `X` entra nela. O veículo é recolhido junto, esteja onde estiver. As marcas **Nave** e **Veículo** mostram onde eles ficaram.
- **Pedras:** cada mundo tem as suas, sempre nos mesmos lugares. Quinas vivas onde não há ar, gastas onde há vento e água.

Em corpos minúsculos, como Fobos, um passo bastaria para sair voando. Ali, os propulsores do traje seguram o jogador no chão.

## Vida

Ninguém sabe com que frequência a vida aparece. O jogo respeita o que se conhece (temperatura, pressão, idade, água e tipo de estrela) e, no que ninguém mediu, escolhe um universo generoso: cerca de um terço dos mundos com continentes tem plantas, e mais da metade dos que passam de 7 bilhões de anos.

| | |
|:-:|:-:|
| ![Grama vermelho-escura ao lado da nave em TRAPPIST-1 e](docs/img/grama-trappist-1e.jpg)<br>**TRAPPIST-1 e**, a 41 anos-luz da Terra | ![Tufos de grama escura no chão alaranjado de Ross 128 b](docs/img/grama-ross-128b.jpg)<br>**Ross 128 b**, a 11 anos-luz |
| ![Grama roxa ao lado da nave em um mundo gerado](docs/img/grama-roxa.jpg)<br>**Grama roxa** em um mundo gerado | ![Grama na Amazônia, na Terra](docs/img/grama-terra.jpg)<br>**Terra**, onde a foto de satélite é verde |

- **Grama:** tem a cor da vegetação de cada mundo e balança com o vento.
- **Ar respirável:** onde ele existe há plantas, porque são elas que produzem o oxigênio. Mesmo ali, a grama falta no gelo, nos desertos e nos lugares muito altos.
- **Tempo:** a vida complexa só surge depois de 3,8 bilhões de anos, com mais chance quanto mais velho o mundo.
- **Exoplanetas reais:** a vida neles é suposição do jogo, porque ninguém a mediu, e a ficha avisa.

## Planetas e luas

### Sistema Solar

O Sistema Solar é o real, com os planetas na posição do dia em que a página é aberta. A Terra, a Lua, Marte, Júpiter, Io, Europa e Ganimedes usam mapas obtidos por sondas e satélites.

| | | |
|:-:|:-:|:-:|
| ![Terra](docs/img/terra.jpg)<br>**Terra** | ![Marte](docs/img/marte.jpg)<br>**Marte** | ![Júpiter](docs/img/jupiter.jpg)<br>**Júpiter** |
| ![Saturno](docs/img/saturno.jpg)<br>**Saturno** | ![Urano](docs/img/urano.jpg)<br>**Urano** | ![Plutão](docs/img/plutao.jpg)<br>**Plutão** |
| ![Lua](docs/img/lua.jpg)<br>**Lua** | ![Europa](docs/img/europa.jpg)<br>**Europa**, com Júpiter ao fundo | ![Io](docs/img/io.jpg)<br>**Io** |
| ![Titã](docs/img/tita.jpg)<br>**Titã** | ![Encélado](docs/img/encelado.jpg)<br>**Encélado** | ![Mimas](docs/img/mimas.jpg)<br>**Mimas** |

Cada mundo tem ficha técnica em três partes: dados físicos, atmosfera e órbita.

![Saturno com a ficha técnica aberta](docs/img/tela-saturno.jpg)

### Mundos distantes

Os exoplanetas têm órbita, massa e raio medidos sempre que existe medição. Aparência e clima são hipóteses do jogo, e a ficha marca como estimado o que não foi observado.

| | | |
|:-:|:-:|:-:|
| ![TRAPPIST-1 e](docs/img/trappist-1e.jpg)<br>**TRAPPIST-1 e** | ![TOI-700 d](docs/img/toi-700d.jpg)<br>**TOI-700 d** | ![WASP-12 b, deformado pela estrela](docs/img/wasp-12b.jpg)<br>**WASP-12 b**, deformado pela estrela |

### Mundos gerados

Em volta das outras estrelas, o gerador cria mundos de quase 30 classes: gigantes de todas as cores, superjúpiteres, superterras, oceanos globais, protoplanetas derretidos. Cada cor exótica tem uma causa plausível, que a ficha explica: o verde de um gigante vem do metano com enxofre, e um mar púrpura, de micróbios que usam a retina em vez da clorofila. Anéis podem ir até o limite de Roche do planeta, sete vezes o raio dele nos casos extremos.

| | | |
|:-:|:-:|:-:|
| ![Gigante roxo com anéis de gelo](docs/img/mundo-roxo.jpg)<br>Gigante roxo com anéis de gelo | ![Gigante índigo e ouro](docs/img/mundo-indigo.jpg)<br>Gigante índigo e ouro | ![Gigante magenta](docs/img/mundo-magenta.jpg)<br>Gigante magenta |
| ![Superterra com superanel](docs/img/mundo-superanel.jpg)<br>Superterra com superanel | ![Superanel tingido por tolinas](docs/img/mundo-superanel-rosa.jpg)<br>Superanel tingido por tolinas | ![Gigante sem faixas, de ventos caóticos](docs/img/mundo-marmore.jpg)<br>Gigante sem faixas, de ventos caóticos |
| ![Mundo oceânico](docs/img/mundo-oceanico.jpg)<br>Mundo oceânico | ![Mares púrpura](docs/img/mundo-mar-purpura.jpg)<br>Mares púrpura | ![Mundo com vida e anéis verdes](docs/img/mundo-vivo-aneis.jpg)<br>Mundo com vida e anéis |
| ![Hiceânico: oceano sob céu de hidrogênio](docs/img/mundo-hiceanico.jpg)<br>Hiceânico: oceano sob céu de hidrogênio | ![Primordial, com 336 milhões de anos](docs/img/mundo-primordial.jpg)<br>Primordial, com 336 milhões de anos | ![Megaterra de lava](docs/img/mundo-lava.jpg)<br>Megaterra de lava |

As fichas são coesas. Tudo sai de uma cadeia só: a idade da estrela limita a do planeta, a luz recebida e a massa decidem se há ar, e o ar decide a temperatura. Por isso nenhum mundo gerado é mais velho que a sua estrela, um mundo sólido só tem ar estável a partir de 600 milhões de anos e mares a partir de 1 bilhão, e água líquida só existe na zona habitável. Uma régua mostra onde o planeta está em relação a ela, e testes automáticos conferem essas regras em dezenas de milhares de mundos.

<details>
<summary><b>As regras que todo mundo gerado precisa cumprir</b></summary>

A temperatura também precisa fechar com a aparência. Os testes refazem a conta por fora do gerador (luz absorvida igual a calor emitido) e reprovam o mundo que não bate:

- Sem ar, vale a temperatura de equilíbrio, com o brilho da própria superfície e um resto de calor interno.
- Rocha acima de cerca de 1.080 °C aparece derretida. Um planeta recém-nascido só continua derretido por inteiro se a gravidade dele segura uma atmosfera de vapor, que prende o calor. Os pequenos esfriam depressa e criam crosta.
- Gás carbônico que passa do ponto de congelar cai como neve e deixa o ar.
- Num mundo de lava, o ar é a própria rocha evaporada, e fica mais espesso quanto mais quente é o lado do dia.
- Cinturões e luas pequenas não existem onde a poeira evaporaria.

Outros testes conferem o resto da física: as órbitas vizinhas guardam a distância que a gravidade exige, nenhuma lua está dentro do limite de Roche nem longe a ponto de escapar, a matéria do interior fecha com a densidade, e a vida complexa só surge depois de 3,8 bilhões de anos, com mais chance quanto mais velho o mundo.

</details>

![Ficha de um gigante gasoso gerado](docs/img/tela-mundo-gerado.jpg)

### Sistemas estelares

Nove em cada dez estrelas geradas da Via Láctea têm planetas, e mais de um em cada cinco sistemas é enorme: chegam a 20 planetas, mais de cem luas e cinco cinturões.

| Sistema Solar | Sistema gerado, com 18 planetas e 133 luas |
|:-:|:-:|
| ![O Sistema Solar visto de cima, com as órbitas](docs/img/tela-sistema-solar.jpg) | ![Sistema HZS HN6803-L7V7, com 18 planetas, 133 luas e 4 cinturões](docs/img/tela-sistema-enorme.jpg) |

## Galáxias

Espirais, barradas, elípticas, lenticulares, irregulares e anelares. As reais aparecem inclinadas como as vemos da Terra, e todas têm ficha técnica com massa, idade, número de estrelas, formação estelar e recursos naturais.

| | | |
|:-:|:-:|:-:|
| ![Andrômeda](docs/img/andromeda.jpg)<br>**Andrômeda** | ![Galáxia do Sombrero](docs/img/sombrero.jpg)<br>**Sombrero** | ![Galáxia do Redemoinho](docs/img/redemoinho.jpg)<br>**Redemoinho (M51)** |
| ![Galáxia da Roda de Carroça](docs/img/roda-de-carroca.jpg)<br>**Roda de Carroça** | ![Objeto de Hoag](docs/img/hoag.jpg)<br>**Objeto de Hoag** | ![Centaurus A](docs/img/centaurus-a.jpg)<br>**Centaurus A** |
| ![NGC 1300](docs/img/ngc-1300.jpg)<br>**NGC 1300** | ![Grande Nuvem de Magalhães](docs/img/nuvem-de-magalhaes.jpg)<br>**Grande Nuvem de Magalhães** | ![Cygnus A](docs/img/cygnus-a.jpg)<br>**Cygnus A** |

### Por dentro

Nenhuma galáxia é cenário. A Via Láctea tem 200 bilhões de estrelas no disco e no bojo, mais 2 bilhões no halo, e cada uma tem número, lugar, ficha e, em muitos casos, um sistema planetário. Ao entrar, o brilho das outras galáxias se apaga, e o céu passa a ser só o daquela.

![A Via Láctea vista de cima do disco](docs/img/via-lactea.jpg)

Quanto mais perto do centro, mais apertadas ficam as estrelas, seja a galáxia espiral, elíptica ou irregular. No parsec central há cerca de 10 milhões de estrelas por parsec cúbico, contra menos de uma por parsec cúbico na vizinhança do Sol, e até 130 mil delas aparecem ao mesmo tempo na tela:

![O centro da Via Láctea, com milhares de estrelas em volta de Sagittarius A*](docs/img/centro-galaxia.jpg)

### Desvio para o vermelho

A luz das galáxias distantes chega avermelhada, como no universo real. Ao se aproximar, a cor passa por laranja e amarelo até revelar a verdadeira. Esta é a M101 vista de 26 bilhões, 6 bilhões, 1,2 bilhão, 120 milhões e 6 milhões de anos-luz:

![A galáxia M101 em cinco distâncias, do vermelho ao azul](docs/img/redshift.jpg)

## Buracos negros

A maioria das galáxias grandes guarda um buraco negro no centro, e a nave pode descer até 2 raios de Schwarzschild. Dentro da galáxia, ele é um objeto como os outros: dá para clicar nele em voo livre, abrir a ficha e viajar até lá. O caminho da luz é calculado raio a raio: o disco de acreção se dobra por cima da sombra, e as estrelas do fundo se deformam em arcos.

| | | |
|:-:|:-:|:-:|
| ![Buraco negro de M87](docs/img/buraco-negro-m87.jpg)<br>**M87**, com jatos | ![Buraco negro de TON 618](docs/img/buraco-negro-ton-618.jpg)<br>**TON 618** | ![Sagittarius A*](docs/img/sagittarius-a.jpg)<br>**Sagittarius A\***, o da Via Láctea |

### Buracos negros estelares

São os restos das estrelas mais massivas: cerca de 100 milhões só na Via Láctea, com 5 a 45 sóis em poucas dezenas de quilômetros. Não emitem luz, e só se percebem porque curvam a imagem do que está atrás. As estrelas, as nebulosas e a companheira que aparecem distorcidas são as mesmas que estão ali no céu.

| | | |
|:-:|:-:|:-:|
| ![Gaia BH3](docs/img/gaia-bh3.jpg)<br>**Gaia BH3**, adormecido | ![Cygnus X-1](docs/img/cygnus-x1.jpg)<br>**Cygnus X-1**, alimentado por uma supergigante | ![GRS 1915+105](docs/img/grs-1915.jpg)<br>**GRS 1915+105**, um microquasar |

Quando têm uma estrela por perto, podem roubar gás dela e ganhar um disco brilhante. Alguns poucos solitários guardam planetas, mundos sem sol que só têm o calor do próprio interior:

![Gigante de gelo em volta de um buraco negro, iluminado só pela claridade da galáxia](docs/img/mundo-buraco-negro.jpg)

A [Bússola Cósmica](#bússola-cósmica) lista os mais próximos: escolha "Buraco negro".

## Estrelas

De anãs vermelhas a hipergigantes, passando por Wolf-Rayet, cefeidas, estrelas de carbono e anãs brancas. Massa e idade definem a fase da vida, o tamanho, a cor, a superfície, a composição e o destino de cada uma.

A ficha mostra quanto do hidrogênio original já foi gasto. Uma estrela nasce com cerca de 70% de hidrogênio em massa, o Sol de hoje já consumiu uns 5% do seu, uma gigante velha gastou boa parte, e uma anã branca é quase só carbono e oxigênio. As estrelas mais antigas do disco também nasceram com menos metais, porque o gás da galáxia ainda era pouco enriquecido.

| | | |
|:-:|:-:|:-:|
| ![Sol](docs/img/sol.jpg)<br>**Sol** | ![Betelgeuse](docs/img/betelgeuse.jpg)<br>**Betelgeuse**, supergigante vermelha | ![Rigel](docs/img/rigel.jpg)<br>**Rigel**, supergigante azul |
| ![Eta Carinae](docs/img/eta-carinae.jpg)<br>**Eta Carinae**, dentro da própria nebulosa | ![Proxima Centauri](docs/img/proxima-centauri.jpg)<br>**Proxima Centauri**, anã vermelha | ![Sirius B](docs/img/sirius-b.jpg)<br>**Sirius B**, anã branca |

Vistas da Terra, as constelações têm o desenho certo: a menos de 25 anos-luz do Sol só existem estrelas reais, e nenhuma estrela inventada brilha a ponto de atrapalhar.

## Estrelas duplas

Quase uma em cada quatro estrelas tem companheira. As duas giram em torno do baricentro, o centro de massa em comum, e os planetas podem seguir três caminhos: orbitar só a estrela A, só a B ou, mais longe, as duas ao mesmo tempo. Cada planeta só nasce onde a órbita é estável.

| Sistema gerado, com planetas em volta de A, de B e das duas | Kepler-16 b, o primeiro planeta confirmado com dois sóis |
|:-:|:-:|
| ![Sistema de estrela dupla visto de cima, com as órbitas](docs/img/tela-estrela-dupla.jpg) | ![Kepler-16 b com a ficha técnica aberta](docs/img/tela-kepler-16.jpg) |

## Pulsares e magnetares

Estrelas de nêutrons com linhas de campo magnético e feixes que giram com elas.

| | | |
|:-:|:-:|:-:|
| ![Pulsar do Caranguejo](docs/img/pulsar-caranguejo.jpg)<br>**Pulsar do Caranguejo**, no meio da sua nebulosa | ![PSR B1919+21](docs/img/pulsar-b1919.jpg)<br>**PSR B1919+21**, o primeiro pulsar descoberto | ![SGR 1806-20](docs/img/magnetar-sgr-1806.jpg)<br>**SGR 1806−20**, magnetar |

## Nebulosas e supernovas

São volumes de gás e poeira, e não imagens planas: dá para dar a volta e entrar. 41 das nebulosas reais tiveram a forma medida em fotografias do céu. A poeira interestelar apaga as distantes, e dentro de cada berçário há estrelas recém-nascidas que se pode visitar.

| | | |
|:-:|:-:|:-:|
| ![Nebulosa de Órion](docs/img/orion.jpg)<br>**Órion** | ![Nebulosa de Carina](docs/img/carina.jpg)<br>**Carina** | ![Nebulosa Cabeça de Cavalo](docs/img/cabeca-de-cavalo.jpg)<br>**Cabeça de Cavalo** |
| ![Nebulosa das Plêiades](docs/img/pleiades.jpg)<br>**Plêiades**, luz refletida na poeira | ![Nebulosa Trífida](docs/img/trifida.jpg)<br>**Trífida** | ![Nebulosa da Roseta](docs/img/roseta.jpg)<br>**Roseta** |
| ![Nebulosa do Anel](docs/img/nebulosa-do-anel.jpg)<br>**Anel**, planetária | ![Nebulosa da Hélice](docs/img/helice.jpg)<br>**Hélice**, planetária | ![Nebulosa Olho de Gato](docs/img/olho-de-gato.jpg)<br>**Olho de Gato**, planetária |
| ![Nebulosa do Caranguejo](docs/img/caranguejo.jpg)<br>**Caranguejo**, resto de supernova | ![Cassiopeia A](docs/img/cassiopeia-a.jpg)<br>**Cassiopeia A**, resto de supernova | ![SN 1987A](docs/img/sn-1987a.jpg)<br>**SN 1987A**, com seus três anéis |

Dentro da Roseta:

![O interior da Nebulosa da Roseta](docs/img/dentro-da-roseta.jpg)

## Bússola Cósmica

A tecla `C` abre a busca. Escolha o que procurar, e aparecem os filtros daquele tipo:

| Tipo | Filtros |
|---|---|
| Galáxia | tipo, tamanho, quantidade de estrelas, núcleo, estrelas nascendo, compra |
| Estrela | tipo, tamanho, planetas, luas, cometas, dupla ou solitária, idade |
| Planeta e lua | tipo, tamanho, atmosfera, vida e o tipo dela, temperatura, entre outros |
| Cometa | cometa ou asteroide, tamanho, tempo da volta, órbita, formato |
| Buraco negro | estelar ou supermassivo, massa, rotação, disco, companheira |
| Nebulosa | tipo, tamanho, idade |

- **Perto de você:** a busca olha os objetos gerados em volta da nave, em qualquer galáxia do universo. O raio vai de 10 a 1.000 anos-luz. Galáxias e buracos negros supermassivos ficam mais longe uns dos outros, e por isso usam milhões de anos-luz.
- **Banco real:** Saturno, Betelgeuse ou Andrômeda aparecem pelo nome mesmo a dezenas de bilhões de anos-luz da Terra. `Enter` abre a ficha do melhor resultado.
- **Em movimento:** o painel congela. Quando a nave para, a busca se refaz sozinha no lugar novo.
- **Muitos resultados:** a busca para em 200, dos mais próximos aos mais distantes, e continua se você pedir.

## O jogo de magnata

1. **Explore.** Voe livremente ou use a Bússola Cósmica.
2. **Avalie.** O preço de uma galáxia é o valor dos elementos químicos que ela contém, de hidrogênio a ouro, por cotações de referência.
3. **Compre.** O contrato traz as cláusulas da galáxia escolhida. Assine, pague e receba o selo de quitado.
4. **Administre.** As propriedades ficam no catálogo, com viagem rápida.

| Bússola Cósmica, com as galáxias próximas, e ficha técnica | Contrato assinado |
|:-:|:-:|
| ![Bússola Cósmica e ficha da Galáxia do Sombrero](docs/img/tela-bussola.jpg) | ![Contrato de compra da Galáxia do Sombrero](docs/img/tela-contrato.jpg) |

O saldo inicial é de US$ 10 tredecilhões (10⁴³). A Via Láctea custa cerca de um décimo disso.

## Controles

| Tecla | Ação |
|---|---|
| `W` `S` | avançar e recuar |
| `A` `D` `R` `F` | deslizar para os lados, subir e descer |
| Arrastar ou setas | girar a nave para o lado do movimento |
| `Q` `E` | inclinar |
| Roda do mouse | acelerador: dez cliques deixam a nave dez vezes mais rápida |
| `+` `−` | acelerador, enquanto a tecla estiver pressionada |
| `Shift` | dez vezes mais rápido |
| Botão direito | orbitar o objeto mais próximo |
| Clique | selecionar galáxia, estrela, nebulosa, planeta ou lua |
| `G` | viajar até o objeto selecionado |
| `I` `B` | entrar na galáxia, mergulhar no buraco negro |
| `N` `L` | entrar no sistema da estrela, mostrar ou esconder as órbitas |
| `C` `P` | Bússola Cósmica, propriedades |
| `T` | pousar ou decolar |
| `X` | sair da nave pousada, entrar nela ou no veículo |
| `O` `V` | modo órbita, assistência de aproximação |
| `Espaço` | parar |
| `H` `M` | esconder a interface, medidor de desempenho |
| `Esc` | fechar o painel ou a ficha aberta e, depois, pausar |

Fora da nave, `W` `A` `S` `D` andam ou dirigem, `Shift` corre e `Espaço` pula ou freia.

No celular, arraste para girar e segure **Avançar** para voar.

### Velocidade

As velocidades vão de metros a bilhões de anos-luz por segundo. Para o ajuste ser fino em qualquer escala:

- **Régua:** a barra mostra só as velocidades próximas da atual, e a régua corre junto. Segurar o cursor na ponta leva a régua adiante.
- **Aceleração gradual:** a nave leva quase um segundo para ficar dez vezes mais rápida, mesmo que o acelerador suba de uma vez. A freada é bem mais rápida.
- **Passar não é entrar:** a nave só entra em um sistema estelar em baixa velocidade, ou quando ele é o destino escolhido. Depressa, ela passa direto, mesmo no núcleo, onde há uma estrela a cada instante.
- **Sem arremesso:** quando a assistência de aproximação segura a nave, o acelerador desce junto. Ao sair de perto do objeto, ela continua no ritmo em que estava.
- **Distância na tela:** o objeto selecionado mostra ao lado quanto falta para chegar a ele. Fora da vista, a distância aparece junto da agulha. Em planetas e estrelas, conta até a superfície; em galáxias e nebulosas, até o centro.

Em alta velocidade, as estrelas e galáxias próximas viram riscos ao passar pela nave. As distantes continuam paradas no fundo.

![Viagem em alta velocidade entre as estrelas da Via Láctea](docs/img/alta-velocidade.jpg)

## Pausa e configurações

O botão **Menu** ou a tecla `Esc` param a nave e os planetas. De lá se continua, se abre a ajuda, se mudam as configurações ou se volta ao menu inicial, com a posição salva.

| Menu de pausa | Configurações, com efeito imediato |
|:-:|:-:|
| ![Menu de pausa com Saturno ao fundo](docs/img/tela-pausa.jpg) | ![Aba de gráficos das configurações](docs/img/tela-configuracoes.jpg) |

Na primeira vez, o jogo escolhe a qualidade conforme a placa de vídeo: Alto nas placas de jogo, Médio nas dedicadas de entrada e Baixo nas integradas. As predefinições mudam cinco opções, e cada uma também pode ser ajustada sozinha:

| Predefinição | Resolução | Estrelas examinadas | Galáxias e nebulosas | Mapa dos planetas | Brilho |
|---|---:|---:|---|---:|---|
| Baixo | 60% | 26 mil | metade dos passos | até 1024 | desligado |
| Médio | 80% | 45 mil | 75% dos passos | até 2048 | normal |
| Alto | 100% | 68 mil | completo | até 2048 | normal |
| Ultra | 140% | 120 mil | 60% mais passos | até 4096 | normal |

Há ainda ajuste automático, limite de quadros, tela cheia, campo de visão, riscos em alta velocidade, tamanho e opacidade da interface, nomes sobre os objetos, letreiro de chegada, contador de quadros por segundo (FPS) e medidor de desempenho. As abas Idioma e Som já existem: por enquanto só há português, e o jogo ainda não tem som.

## Como rodar

É preciso um navegador com WebGL 2 e conexão com a internet, porque o Three.js vem de um CDN. Para o servidor local e os testes, use o Node 20 ou mais recente.

```bash
git clone https://github.com/PedroRafael04/galaxy-tycoon.git
cd galaxy-tycoon
npm run dev     # http://localhost:5173
npm test        # testes do universo, da economia e do desenho
```

| | Placa de vídeo | Predefinição |
|---|---|---|
| Mínimo | NVIDIA GeForce MX450 ou equivalente, com 2 GB | Baixo ou Médio |
| Recomendado | NVIDIA GeForce RTX 4060 Ti, AMD Radeon RX 7600 ou equivalente | Alto ou Ultra |

Em placas integradas o voo no espaço é fluido, mas o chão dos mundos fica abaixo de 60 quadros por segundo. Se a placa de vídeo reiniciar no meio do voo, o jogo salva, avisa, baixa a qualidade um nível e continua do mesmo ponto. A primeira abertura demora mais, porque os shaders são compilados; as seguintes usam o que o navegador guardou.

Em notebooks com duas placas, o navegador pode escolher a integrada: a tela inicial mostra qual está em uso e explica como trocar.

## Situação do projeto

O jogo está em desenvolvimento. Já funcionam a viagem por todo o universo, o pouso, a exploração a pé e com veículo e a compra de galáxias. O próximo passo é a economia: as galáxias compradas ainda não rendem dinheiro.

A estrutura do código, as decisões técnicas e os cuidados ao alterar o universo estão em **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

## Realismo e licença poética

A cosmologia, a evolução das estrelas, os buracos negros e os sistemas planetários seguem modelos científicos simplificados. Algumas coisas foram exageradas para ficarem visíveis ou bonitas: cores de nebulosas, espessura de atmosferas, rotação dos planetas vista do espaço e intensidade do desvio para o vermelho. Perto do chão, a rotação volta ao ritmo real. As medidas das fichas não recebem esse exagero.

## Créditos e fontes

| Dados | Fonte | Licença |
|---|---|---|
| Galáxias do Grupo Local | [Local Volume Database](https://github.com/apace7/local_volume_database) (Pace, 2025) | CC0 |
| Galáxias célebres e nebulosas | [OpenNGC](https://github.com/mattiaverga/OpenNGC) | CC BY-SA 4.0 |
| Estrelas | [HYG Database v4.1](https://github.com/astronexus/HYG-Database) | CC BY-SA 4.0 |
| Exoplanetas | [Open Exoplanet Catalogue](https://github.com/OpenExoplanetCatalogue/open_exoplanet_catalogue) | MIT |
| Formas de nebulosas | medidas no [Digitized Sky Survey 2](https://archive.stsci.edu/dss/) | direitos reservados; o repositório não contém as imagens |
| Mapas de Marte, de Júpiter e de suas luas | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | sem direitos autorais |
| Mapa da Terra | [three-globe](https://github.com/vasturiano/three-globe) | MIT |
| Buracos negros e estrelas duplas | Gaia Collaboration (2024), El-Badry et al. (2023), Sahu et al. (2025), Miller-Jones et al. (2021) e outros, em `js/data/binaries.js` | dados publicados |
| Mapa da Lua e motor gráfico | [Three.js](https://github.com/mrdoob/three.js) | MIT |

Criado por [Pedro Rafael](https://github.com/PedroRafael04), com código escrito em parceria com o Claude, da Anthropic. Todas as imagens desta página são capturas do próprio jogo.
