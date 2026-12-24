// Cores exóticas dos mundos sorteados, cada uma com uma causa plausível: [nome, por quê, 5 cores]. A ficha mostra o nome e a causa.
// Gasosos: as 4 primeiras cores vão da faixa mais escura à mais clara, e a 5ª é o contraste. Sólidos: do ponto mais baixo ao mais alto.
const COLD = [
  ['Rosa', 'A luz da estrela cozinha o metano e cria uma névoa rosada de tolinas', ['#8e3f5c', '#c26f8a', '#e9a9b9', '#f8dfe2', '#7a2f5a']],
  ['Roxo', 'Cristais finos de amônia espalham o violeta sobre um fundo escuro', ['#3d2466', '#6a43a0', '#9b74cc', '#d6bdf0', '#2b1650']],
  ['Verde', 'O metano absorve o vermelho e o enxofre absorve o azul: sobra o verde', ['#1f5a3c', '#3c8a5c', '#7cba86', '#d2ecc4', '#14452f']],
  ['Verde-oliva', 'Compostos de enxofre amarelos misturados a uma névoa azulada', ['#5a6b1e', '#8ea334', '#c3d16a', '#eef3bd', '#41521a']],
  ['Dourado', 'Cristais de enxofre e fósforo flutuam acima da amônia', ['#8a5a14', '#c48a26', '#ecc25c', '#fbeeb4', '#6b3d10']],
  ['Carmim', 'A luz quebra a fosfina e deixa fósforo vermelho nas nuvens', ['#5c1420', '#963040', '#cf6a66', '#f2c4ae', '#3f0d1a']],
  ['Turquesa e salmão', 'Faixas limpas, azuladas de metano, entre faixas de tolinas', ['#14606a', '#2f97a0', '#86cdc8', '#f3e3cf', '#d8765a']],
  ['Índigo e ouro', 'Clareiras fundas e azuis entre nuvens carregadas de enxofre', ['#1f2a6b', '#3c4fa6', '#7f92d6', '#e9e2c8', '#c9973e']],
], WATER = [
  ['Lilás-pérola', 'Gelo de água muito fino por cima de uma névoa violeta', ['#8f7cb6', '#b6a6d8', '#dad0ee', '#f8f5fc', '#6e5c9c']],
  ['Menta', 'Nuvens de água sobre metano, que absorve o vermelho', ['#6fb498', '#9bd2ba', '#cbeada', '#f5fcf8', '#4c9476']],
  ['Rosa-claro', 'Nuvens brancas manchadas por névoa de tolinas', ['#c9889a', '#e2adb9', '#f3d3d8', '#fdf5f4', '#aa6478']],
  ['Branco e azul', 'Buracos nas nuvens deixam ver o hidrogênio limpo e azul', ['#3f74b8', '#86aede', '#d3e3f4', '#fbfdff', '#2c5a9c']],
], CLEAR = [
  ['Violeta', 'O hidrogênio espalha o azul e o violeta, e o potássio absorve o resto', ['#2d1a78', '#4a30a8', '#7658d0', '#ad97ea', '#1d0f57']],
  ['Magenta', 'O brilho vermelho do próprio calor se soma ao azul espalhado, como em GJ 504 b', ['#5e1250', '#8e2478', '#c04c9e', '#e592c6', '#420a3a']],
  ['Esmeralda', 'Vapor de água e metano absorvem o vermelho e o violeta', ['#0b5a4a', '#128068', '#3fae8c', '#93dcbc', '#073f35']],
  ['Azul-elétrico', 'Hidrogênio puro e sem névoa alguma, até centenas de quilômetros de fundo', ['#0a2fa8', '#1a54d8', '#4a86f0', '#9cc4fb', '#061f78']],
  ['Turquesa', 'Um pouco de metano tira o vermelho da luz espalhada', ['#0b6078', '#14869c', '#44b2bd', '#9adfdc', '#074556']],
], ALKALI = [
  ['Azul-cobalto', 'Gotas de vidro sopradas por ventos supersônicos, como em HD 189733 b', ['#0d2a6e', '#1a409a', '#2f5fc0', '#5f8ddb', '#0a1d52']],
  ['Vinho', 'O sódio absorve o amarelo, e o planeta já começa a brilhar em vermelho', ['#2c0a1c', '#54142f', '#8a2a44', '#b95a5e', '#1a0612']],
  ['Verde-petróleo', 'Os vapores de sódio e potássio absorvem as pontas do arco-íris', ['#08201f', '#0f3b38', '#1f5e55', '#48907c', '#051615']],
  ['Ametista', 'O sódio absorve o amarelo e deixa passar o vermelho e o azul', ['#1a0d33', '#33195c', '#553090', '#8658c2', '#0f0720']],
], SILICATE = [
  ['Púrpura em brasa', 'Vapor de titânio no alto e nuvens de rocha incandescente embaixo', ['#2a0f3c', '#5c1f66', '#a03a80', '#ec7a86', '#190824']],
  ['Ouro fundido', 'Nuvens de ferro e silicatos brilham com o próprio calor', ['#3c2404', '#7c4c08', '#c8861a', '#ffd45e', '#241402']],
], ICEGIANT = [
  ['Rosa-gelo', 'Uma névoa de tolinas cobre o azul do metano', ['#a85674', '#c67c94', '#dfa5b5', '#f4d5dc', '#883c5e']],
  ['Lilás', 'Névoa avermelhada e metano azul, somados', ['#6549ae', '#866cc6', '#aa96dc', '#d5c9f0', '#4e3796']],
  ['Verde-jade', 'Metano e sulfeto de hidrogênio absorvem as duas pontas do espectro', ['#268662', '#48a982', '#7fcba6', '#c1ead4', '#1b6b4c']],
  ['Ciano', 'Metano abundante sob uma névoa muito fina, como em Urano', ['#0f93ae', '#30b4c9', '#78d5de', '#c4f1f0', '#0a7489']],
  ['Azul-marinho', 'Metano profundo e quase nenhuma nuvem', ['#0f2a6a', '#1c4190', '#3a66b8', '#7a9fdc', '#0a1c4c']],
], HAZE = [
  ['Pêssego', 'Névoa de hidrocarbonetos, como a fumaça de um incêndio', ['#c3764a', '#da9a6e', '#ecbf9a', '#f9e4ce', '#a55b34']],
  ['Lavanda', 'Partículas minúsculas de névoa espalham o violeta', ['#7a68b4', '#998ac9', '#bbb0dd', '#dfd9f1', '#62509c']],
  ['Hortelã', 'Vapor de água e metano sob uma névoa clara', ['#4fa58c', '#77c0aa', '#a5d8c8', '#d7f0e7', '#388a72']],
  ['Rosa-chá', 'Tolinas suspensas em uma atmosfera de vapor', ['#b8687c', '#cf8c9b', '#e3b3bd', '#f5dcdf', '#984c62']],
  ['Musgo', 'Compostos de enxofre em uma névoa espessa', ['#66793a', '#859a54', '#a9ba7e', '#d6e0b4', '#4d5f2a']],
  ['Azul-celeste', 'Pouca névoa: o hidrogênio e o vapor espalham o azul', ['#4384c4', '#68a3d8', '#98c4e8', '#d0e6f7', '#2f6cab']],
];
export const GAS_TONES = { ammonia: COLD, water: WATER, clear: CLEAR, alkali: ALKALI, silicate: SILICATE, icegiant: ICEGIANT, neptunian: HAZE, subneptune: HAZE, puffy: HAZE };

export const DESERT_TONES = [
  ['Branco', 'Planícies de sal que restaram de mares evaporados', ['#a89c8c', '#cdc4b6', '#e4ddd2', '#f2eee7', '#fdfcfa']],
  ['Turquesa', 'Minerais de cobre oxidado cobrem as dunas', ['#1f5a58', '#3a8580', '#6aada2', '#a3cfc2', '#dcece2']],
  ['Preto', 'Areia de basalto, moída de lava antiga', ['#141416', '#232427', '#35373b', '#4d5055', '#777c83']],
  ['Carmesim', 'Óxido de ferro em pó, mais fino e mais escuro que o de Marte', ['#4a1210', '#7a221c', '#a63a2c', '#c9614a', '#e8a184']],
  ['Dourado', 'Enxofre e areia de quartzo', ['#7a5a14', '#ab8426', '#d3ad48', '#eccf7e', '#fbeec0']],
  ['Rosa', 'Feldspato rosado e poeira de manganês', ['#74404c', '#a3636f', '#c98d94', '#e4b8ba', '#f7dfdd']],
  ['Verde', 'Areia de olivina, um mineral que veio do manto', ['#3a4a1e', '#5c7030', '#84984a', '#adbb76', '#dbe2b4']],
];
export const ICE_TONES = [
  ['Azul-glacial', 'Gelo antigo e comprimido, sem bolhas de ar', ['#2f74a8', '#5a9cc8', '#8fc3e0', '#c4e2f1', '#f3fafd']],
  ['Verde-água', 'Gelo de metano misturado ao de água', ['#4f9c92', '#7cbcb0', '#a9d6cb', '#d2ebe3', '#f3fbf8']],
  ['Rosado', 'Tolinas: matéria orgânica criada pela luz sobre o gelo', ['#9a4a4a', '#bf7670', '#daa49b', '#edcfc6', '#fbf0ea']],
  ['Lilás', 'Gelo com sais irradiados pela estrela', ['#6d5a94', '#9482b4', '#b8aad0', '#d8cfe6', '#f6f3fa']],
  ['Amarelado', 'Enxofre trazido do interior pelas rachaduras', ['#a08a4a', '#c2ae6c', '#dccd96', '#ede4c2', '#fbf8ea']],
  ['Cinza-carvão', 'Poeira de carbono sobre gelo sujo', ['#24262a', '#3c3f45', '#5a5e65', '#81868d', '#c0c5cb']],
];
/** [nome, por quê, [mar fundo, mar raso]]. Só em mundos com vida, que é quem tinge o mar. */
export const SEA_TONES = [
  ['Mar esmeralda', 'Algas verdes florescem por oceanos inteiros', ['#0a5c46', '#2fae7e']], ['Mar púrpura', 'Micróbios roxos usam a retina, e não a clorofila, para captar luz', ['#3d1c6e', '#8a4cc4']],
  ['Mar vermelho', 'Uma maré vermelha de algas, em escala planetária', ['#611a24', '#c2483f']], ['Mar turquesa', 'Algas com carapaças de calcário deixam a água leitosa', ['#0f7690', '#58d6d2']], ['Mar dourado', 'Diatomáceas tingem a superfície de âmbar', ['#664a12', '#cfa03c']],
];
/** Céus de hidrogênio dos mundos hiceânicos: [nome, por quê, cor clara, cor escura]. */
export const HAZE_TONES = [
  ['Turquesa', 'Metano e vapor de água sob o hidrogênio', '#a9e0e0', '#2f8b98'], ['Rosa', 'Névoa de tolinas sobre um oceano morno', '#f2c3cd', '#b06884'], ['Lavanda', 'Névoa muito fina, que espalha o violeta', '#d5c9f2', '#7f6bb6'], ['Verde-água', 'Compostos de enxofre em pequenas quantidades', '#c4eccd', '#4f9f7c'], ['Azul-claro', 'Hidrogênio limpo sobre nuvens de água', '#cfe4f8', '#4e86c4'],
];
