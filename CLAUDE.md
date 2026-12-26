# Galaxy Tycoon

Leia `README.md` e `docs/ARQUITETURA.md` antes de mexer no código.

## Regras
- Trate o dono do projeto por "senhor".
- Foco só no PC. Não teste nem otimize para celular, mas não remova o que já existe sem ele pedir.
- WebGL 2, Three.js e JavaScript puro, sem etapa de build.
- Não altere `UNIVERSE_SEED`, a ordem dos sorteios, os ids do Atlas nem os saves.
- Uma etapa por vez. Cada uma termina com `npm test`, teste no navegador com a placa dedicada, README, ARQUITETURA, versão e commit na `main` com ele como coautor. Depois, diga o que ele deve testar e espere o retorno.
- Ele roda o jogo no próprio PC. Enviar ao GitHub e atualizar o artefato, só com a autorização dele.

## Etapas do pouso
1. Mundos sólidos sem ar: terreno, descida, colisão, pouso e decolagem (0.22.0), e corpos irregulares (0.22.1).
2. Atmosfera e céu vistos do chão, com pouso em todo mundo que tem superfície (0.23.0).
3. Oceanos com ondas, nuvens com volume e clima, com a nave flutuando sobre as nuvens dos gigantes gasosos (0.24.0).
4. Rochas, grama e exploração a pé ou com veículo (0.25.0).

Perto do chão, a rotação do mundo desacelera até o ritmo real.
