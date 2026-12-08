# F1 Vale Gold Edition v4.4.0 · Calibração das pistas

## Fontes e método

Cada uma das 23 pistas do calendário usa duas voltas da temporada 2026, de pilotos diferentes. Uma volta ajusta o motor e a outra é reservada para validação. Foram cruzados tempos dos três setores, GPS, velocidade, RPM, marcha, acelerador, indicador de freio, stint e tempo. Para validar o perfil seco, as duas voltas precisaram usar slicks e ter os três registros próximos de chuva iguais a zero. Os dados foram consultados em 8 de dezembro de 2026. [OpenF1](https://openf1.org/) · [Sessões de 2026](https://api.openf1.org/v1/sessions?year=2026)

1. A triagem rejeita voltas de saída, setores incompletos, lacunas, velocidades congeladas e trajetórias que não fecham. Em Suzuka, uma volta mais rápida apresentou congelamento de amostras e foi substituída por outro par de pilotos.
2. O GPS é alinhado ao início da volta e simplificado para 160 pontos por circuito. Quando disponível e coerente com ambas as passagens, o ponto de referência do MultiViewer auxilia o alinhamento. Em Madrid e Sepang, o ajuste usa o fechamento da trajetória GPS. [MultiViewer](https://multiviewer.app/)
3. A integração de velocidade em tempo gera coordenadas de distância normalizada. Os tempos de setor reportados no feed determinam as duas divisões de distância. O mapa, a cronometragem e os carros usam essas mesmas divisões durante o jogo.
4. A velocidade e o pedal são interpolados em 96 amostras por pista. O motor integra o próximo movimento e ajusta o limite ao longo da pista. Marcha e RPM usam estatísticas das amostras públicas. Os ganhos por setor são calibrados em uma volta-padrão lançada, com pneus macios, 7 kg na largada da simulação e pista a 35 °C.
5. O mesmo procedimento compara a volta simulada com a velocidade e os setores da volta reservada. A comparação não altera os ganhos. O gráfico do jogo usa a volta reservada.
6. A classificação de Interlagos teve voltas de referência em intermediários. O perfil seco usa o TL3 de 2026. A referência de classificação de 1:26,745 em intermediários fica separada no painel.

## Resultado do teste de referência

| Medida de erro médio absoluto nas 23 pistas | v4.3.0 | v4.4.0 |
| --- | ---: | ---: |
| Tempo de volta contra a volta de controle | 3,02 s | 0,16 s |
| Velocidade, em 96 pontos de distância por pista | 62,94 km/h | 9,14 km/h |

A volta-padrão usou as mesmas condições no motor antigo e no novo. Os resultados descrevem uma validação de volta seca de referência. As corridas com combustível, diferentes carros, pneus, clima e decisões de estratégia terão outros tempos. O desvio médio absoluto por setor no modelo novo foi 0,134 s. A maior diferença absoluta entre a volta-padrão e a volta de controle foi 0,837 s em Baku.

## Uso no celular

- **Pista** mostra o traçado GPS, os setores e a posição do carro. **Seguir piloto** mantém o carro selecionado no mapa.
- **Telemetria**, no menu da carreira, mostra o tempo, setores e pico registrado da volta de controle. Compare com seus carros no gráfico. As largadas, voltas de box e outros casos inválidos podem ficar fora da melhor volta.
- O CSV registra velocidade, tempo, acelerador, freio, marcha e RPM calculados pelo jogo. O freio observado na fonte sinaliza aplicação e não mede pressão. O percentual no CSV representa o modelo de frenagem.
- A bancada de marcações e os gráficos funcionam offline depois que o projeto é servido no navegador. **Fonte OpenF1** é um link externo opcional.

## Limites e licença

Os dados históricos são agregados e transformados, com fonte e sessão em cada entrada. A licença indicada pelo OpenF1 é CC BY-NC-SA 4.0. Esta edição de fã é para uso não comercial. Os mapas são projeções simplificadas de GPS, sem margem de pista, elevação física ou curvas topográficas certificadas. Combustível, pressão de freio, temperatura, energia do ERS, desgaste e aderência de chuva continuam estimados pelo motor do jogo. A amostra de corrida em cada arquivo é a mediana de nove voltas rápidas elegíveis, para consulta. [Licença CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) · [OpenF1](https://openf1.org/)

A carreira continua na temporada 2026. A validação de navegação e de gráfico usou Chromium com emulação de toque. Medições em iPhone e Android físicos ficam pendentes.

## Sessões e voltas de referência

| Pista | Sessão UTC | Volta de ajuste | Volta de controle | Erro médio de velocidade | Fonte |
| --- | --- | ---: | ---: | ---: | --- |
| Albert Park | 2026-03-07 (Classificação) | #63, V21 · 78.518 s | #12, V17 · 78.811 s | 5.52 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11230) |
| Shanghai International Circuit | 2026-03-14 (Classificação) | #12, V14 · 92.064 s | #63, V12 · 92.286 s | 11.96 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11241) |
| Suzuka Circuit | 2026-03-28 (Classificação) | #63, V17 · 89.076 s | #81, V16 · 89.132 s | 7.41 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11249) |
| Miami International Autodrome | 2026-05-02 (Classificação) | #12, V14 · 87.798 s | #3, V14 · 87.964 s | 10.00 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11276) |
| Circuit Gilles-Villeneuve | 2026-05-23 (Classificação) | #63, V23 · 72.578 s | #12, V23 · 72.646 s | 9.11 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11287) |
| Circuit de Monaco | 2026-06-06 (Classificação) | #12, V27 · 72.051 s | #3, V25 · 72.094 s | 10.98 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11295) |
| Circuit de Barcelona-Catalunya | 2026-06-13 (Classificação) | #63, V12 · 74.679 s | #44, V13 · 74.743 s | 6.00 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11303) |
| Red Bull Ring | 2026-06-27 (Classificação) | #63, V19 · 66.113 s | #16, V14 · 66.349 s | 6.03 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11311) |
| Silverstone Circuit | 2026-07-04 (Classificação) | #12, V18 · 88.111 s | #16, V17 · 88.286 s | 4.67 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11322) |
| Circuit de Spa-Francorchamps | 2026-07-18 (Classificação) | #12, V14 · 104.361 s | #3, V11 · 104.678 s | 8.65 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11330) |
| Hungaroring | 2026-07-25 (Classificação) | #1, V15 · 77.207 s | #44, V11 · 77.219 s | 7.54 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11338) |
| Circuit Zandvoort | 2026-08-22 (Classificação) | #1, V20 · 71.163 s | #63, V19 · 71.265 s | 5.87 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11349) |
| Autodromo Nazionale Monza | 2026-09-05 (Classificação) | #10, V17 · 81.786 s | #63, V16 · 81.846 s | 19.69 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11357) |
| MADRING | 2026-09-12 (Classificação) | #1, V18 · 91.824 s | #12, V19 · 91.835 s | 6.55 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11365) |
| Baku City Circuit | 2026-09-25 (Classificação) | #63, V25 · 102.526 s | #16, V22 · 103.363 s | 8.95 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11373) |
| Sepang International Circuit | 2026-10-03 (Classificação) | #3, V11 · 95.130 s | #44, V14 · 95.428 s | 17.51 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11730) |
| Marina Bay Street Circuit | 2026-10-10 (Classificação) | #3, V11 · 91.373 s | #16, V24 · 91.427 s | 8.74 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11384) |
| Circuit of the Americas | 2026-10-24 (Classificação) | #12, V14 · 94.035 s | #16, V8 · 94.198 s | 7.64 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11392) |
| Autódromo Hermanos Rodríguez | 2026-10-31 (Classificação) | #44, V19 · 76.514 s | #63, V21 · 76.523 s | 9.82 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11400) |
| Autódromo José Carlos Pace | 2026-11-07 (TL3) | #3, V13 · 71.622 s | #12, V14 · 71.647 s | 9.09 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11407) |
| Las Vegas Strip Circuit | 2026-11-21 (Classificação) | #12, V25 · 93.893 s | #3, V17 · 94.151 s | 11.40 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11416) |
| Lusail International Circuit | 2026-11-28 (Classificação) | #63, V8 · 81.695 s | #12, V14 · 81.823 s | 5.34 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11424) |
| Yas Marina Circuit | 2026-12-05 (Classificação) | #6, V11 · 83.956 s | #12, V19 · 84.073 s | 11.72 km/h | [Tempos](https://api.openf1.org/v1/laps?session_key=11432) |

## Regressão

Execute `node --test tests/*.test.mjs`. O teste automatizado roda a volta-padrão nos 23 circuitos e confere os tempos de ajuste e de controle. A regressão no navegador percorreu GP e Sprint, salvamento e retomada, troca de abas e comandos por toque em 360 × 800, 390 × 844 e 844 × 390. A volta inteira e o gráfico comparativo foram testados em 390 × 844.
