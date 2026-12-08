# Fase 02 · Visual móvel e simulação

## Escopo

A v4.3.0 parte do ZIP v4.2.0. A contribuição desta fase é a experiência em pista, com prioridade para toque e retrato. O jogador continua como diretor de equipe, com visão 2D que acompanha o piloto selecionado e comandos de corrida para os dois carros. A segunda temporada e a renovação contratual plurianual permanecem no roadmap de carreira.

## Modelo da corrida

O motor atualiza a posição em passos fixos de 0,25 s. Integra a velocidade em metros, calcula rotação e marcha por faixas, aplica aceleração e limita a velocidade quando há curva ou frenagem à frente. Os fatores de desempenho vêm do piloto, carro, P&D, acerto e estratégia. A quantidade de combustível afeta a massa. Os modos de motor alteram consumo e temperatura. O ERS recupera energia nas frenagens e a usa em retas elegíveis. Chuva, desgaste e temperatura deslocam a aderência. A telemetria de pedal, freio e ERS acompanha o estado calculado pelo mesmo integrador.

A projeção de combustível indica margem até a bandeirada para o modo escolhido. A escolha de pneus inclui três compostos de seco, intermediário e chuva. A ordem de parada entra no fim da volta e distingue entrada, serviço e saída. GP seco usa o critério de dois compostos e parada concluída que a edição anterior já adotava. Em neutralização, o modelo limita o ritmo e conserva a ordem de carros que permanecem na pista. Depois da passagem do líder, os demais completam a volta em andamento. Classificação usa voltas, tempo de chegada e penalidades.

Três setores usam cruzamento de distância interpolado, e o intervalo ao vivo usa o último setor comum. O delta compara posições equivalentes à melhor volta do piloto. O relatório pode exportar a distância, tempo, velocidade e percentuais de acelerador e freio de cada carro. Uma volta incompleta, de saída, box ou neutralização pode ficar fora da melhor marca.

## Limites conhecidos

- Os traçados e perfis de velocidade são esquemáticos. Distâncias nominais, aderência, ERS, transmissão, neutralizações e incidentes são aproximações calibradas para esta edição. Validação contra telemetria de equipes ou modelos físicos de circuito continua pendente.
- A câmera segue o piloto no mapa 2D. A série v4.3 mantém a interface de gestão para pilotagem estratégica.
- A retomada preserva o progresso ao acionar **Sair e salvar** durante a corrida. Em treinos e classificação, persistem telemetria e os marcos de fim de semana já suportados.
- O acabamento foi verificado no Chromium com emulação de toque. Safari/iOS e Android em aparelhos físicos ainda requerem verificação.
- A abertura continua opcional. O arquivo MP4 passou de cerca de 15,5 MB para 3,6 MB, com 540p e a mesma duração.
- A publicação do jogo em loja ainda depende de confirmar os direitos dos materiais preexistentes.

## Verificação

O pacote inclui testes para unidades de movimento e telemetria, aderência por composto, setor, ordem de chegada, consumo e exportação CSV. A regressão da carreira cobre 23 etapas e seis Sprints por resultados simulados. Os testes de navegador cobrem as etapas percorridas ao vivo e o fluxo mobile.

A documentação pública de regulamentos serviu de referência de contexto. As regras da edição estão descritas acima. [FIA — Regulamentos da Fórmula 1](https://www.fia.com/regulation/category/110)
