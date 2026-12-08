# Fase 05 · Carreira contínua

## Como funciona a virada

Ao registrar a bandeirada do último GP, o jogo salva o resultado e abre automaticamente a temporada seguinte. O pódio permanece visível para celebrar a etapa. Se você fechar ou recarregar o jogo no pódio, **Continuar** abre a pré-temporada que já foi gravada. O campeonato completo fica na carreira, e a pontuação e o teto reiniciam no novo ano.

Os últimos quatro GPs mostram no Painel os contratos que vencem. **Equipe** permite negociar antes da virada. Um save v4.5 que estava parado na confirmação da pré-temporada é migrado quando você continua ou importa.

## Consequências no próximo ano

| Decisão ou resultado | Consequência simulada |
| --- | --- |
| Posição de construtores | A equipe recebe US$ 27 milhões de orçamento-base, mais US$ 1,2 milhão por posição acima da última. O fechamento desconta folha e manutenção estimadas da entressafra. Caixa e dívidas passam para o próximo ano. |
| Resultado frente à meta | A classificação afeta a confiança, as advertências e a meta seguinte. Uma demissão abre propostas de outras equipes. A carreira continua no mesmo campeonato. |
| Desenvolvimento do carro | Melhorias e projetos passam de ano. A posição de construtores também dá entre 6 e 16 pontos de pesquisa a cada virada, com mais recursos para equipes atrás. Cada novo projeto consome 4 pontos. A cada quatro anos entram regras que reduzem parte da vantagem acumulada e recalibram projetos abertos. |
| Contratos e ativações | Salários, renovações, vencimentos e caixa passam pela virada. Campanhas de marca e desempenho mexem na relação com patrocinadores e influenciam propostas futuras. |
| Desempenho dos rivais e idade | Pilotos e equipes rivais evoluem. Jovens progridem, veteranos perdem ritmo com a idade, contratos vencem e aposentadorias ocorrem. Vagas são preenchidas por pilotos disponíveis e estreantes fictícios. O mesmo grid que sai do mercado é usado na simulação em pista. |
| Empates | Após pontos e vitórias, valem segundos lugares, terceiros lugares e as demais posições em GPs. |

O modelo de regulamento, evolução técnica, envelhecimento, mercado e finanças é de simulação. As 23 pistas continuam usando os traçados e a telemetria histórica calibrados com referências de 2026. A carreira gera os próximos anos de forma fictícia com base nesse calendário.

## Save e testes

O arquivo local conserva campeões e resumos das últimas 60 temporadas, classificações completas das últimas cinco e totais acumulados da carreira. Logs, troféus individuais antigos e detalhes de projetos têm retenção limitada para o arquivo continuar cabendo no armazenamento local. A promoção de novos pilotos mantém 22 assentos em cada campeonato.

O cenário de longevidade percorreu 72 temporadas, de 2026 até a abertura de 2098, com 22 assentos únicos, aposentadorias, mudanças de regulamento, migração e verificações do tamanho do save. O teste de interface cobriu renovação, a última corrida de 2026, recarga durante o pódio e a primeira corrida de 2027. A regressão de toque usou Chromium em retrato e paisagem. A homologação em aparelhos físicos continua pendente.

Os dados OpenF1 contidos na calibração de 2026 são destinados ao uso não comercial. [Documentação da calibração](CALIBRACAO-v4.4.md) · [OpenF1](https://openf1.org/)
