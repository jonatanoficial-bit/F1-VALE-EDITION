# Changelog

## 4.7.0 · Cockpit mobile

- Barra inferior com pausa, velocidade da simulação, box e navegação. Mapa enquadrado pelo traçado e painel com posição, velocidade, marcha, diferença de tempo para o carro à frente e condição dos pneus.
- Atalho de box com escolha de composto, confirmação e cancelamento antes da entrada. Espera obrigatória, carro fora da prova e última volta têm indicação de estado.
- Telemetria detalhada, rádio, clima e ajustes acessíveis em **Estratégia**. As áreas fora da vista recebem menos atualizações.
- Pausar um GP ou Sprint grava o ponto atual. A mudança para segundo plano pausa e grava quando o navegador sinaliza que a página foi ocultada.
- Teste de GP em Albert Park com perfis de toque Pixel 7 em Chromium e iPhone 13 em WebKit. Os perfis rodam em Linux. A homologação em aparelhos físicos segue pendente.

## 4.6.0 · Carreira contínua

- A bandeirada final arquiva o ano, acerta as contas e salva o próximo automaticamente. Saves da v4.5 parados no encerramento também avançam ao serem carregados.
- Posições finais mudam a distribuição, a meta do conselho e os recursos de pesquisa. Despesas da entressafra são lançadas no caixa.
- Pilotos envelhecem, evoluem, mudam de equipe e se aposentam. Novos pilotos sustentam o grid. As equipes rivais carregam desempenho técnico de uma temporada para outra.
- O novo regulamento a cada quatro temporadas reduz parte dos ganhos acumulados e dos projetos em andamento. A classificação usa contagem de resultados para desempates.
- A pré-temporada e os avisos de fim de contrato aparecem no painel compacto do celular. O save mantém totais acumulados e limita o volume de históricos detalhados.

## 4.5.0 · Carreira e navegação móvel

- Transição para a temporada seguinte, com histórico por ano, novos pontos de campeonato, teto reiniciado e aporte baseado na posição de construtores.
- Contratos com validade por ano e extensões futuras para pilotos, staff e patrocinadores. Expirações removem o vínculo e assentos vagos recebem reservas.
- Metas de preparação entre GPs para acerto, desenvolvimento, caixa e renovação. O bônus é contabilizado uma vez.
- Painel móvel com próximo GP, ação principal e quatro atalhos. Calendário, arquivo do save e ferramentas secundárias usam expansão sob demanda.
- Corrida móvel com seletor de velocidade e ajustes finos de estratégia recolhidos. E-mails, contratos e entrada de carreira foram compactados.
- Migração de saves v4.4 e regressões de renovação, virada de temporada e primeiro GP de 2027.

## 4.4.0 · Pistas calibradas com referências de 2026

- Perfis de 96 pontos por pista, traçados GPS em 23 circuitos e postos de setor alinhados à distância na pista.
- Velocidade, aceleração, marcha e RPM usam referências observadas. P&D, pneus, combustível, modos de motor, tráfego e clima continuam alterando o resultado simulado.
- Referência histórica com volta, setores, pico medido, faixa de velocidade e fonte. Gráfico comparativo responsivo e exportação com marcha e RPM.
- Saves v4.3 preservam progresso, clima, estratégia e resultado. Trechos de volta gravados com setores antigos entram de novo na cronometragem a partir da próxima passagem.
- Em Interlagos, o perfil seco usa o TL3. A volta com intermediários da classificação aparece separadamente.

## 4.3.0 · Visual móvel e simulação

- Transmissão redesenhada com abas Pista, Estratégia e Tempos no celular, mapa de três setores e câmera que segue o piloto.
- Movimento integrado em metros a cada 0,25 s. Ritmo usa perfil de pista, frenagem, desgaste, temperatura, massa, tráfego, acerto, desenvolvimento e modos de motor/ERS.
- Telemetria com marcha, RPM, pedal, freio, combustível, ERS, setores, velocidade máxima e delta por distância. Relatório com gráfico e CSV dos dois carros.
- Paradas entram no fim da volta. Bandeirada registra a passagem de cada carro e classificação incorpora distância e penalidades. Neutralizações limitam velocidade e ultrapassagens em pista.
- Retomada de GP ou Sprint de ponto explicitamente gravado, com corrida pausada ao voltar.
- Briefing apresenta a posição-alvo do conselho. O vídeo foi recodificado para diminuir a entrega móvel. A temporada continua em 2026.

## 4.2.0 · Edição aprimorada

- Save com recuperação automática de backup, validação de importação, tratamento de falha de armazenamento e confirmação antes de substituir a carreira. A migração preserva o horário da última gravação.
- Carreira sequencial com GP liberado pelo calendário, guarda contra resultados duplicados e encerramento idempotente. O calendário exibe a temporada toda.
- Parcelas atualizam o saldo contratado. A previsão usa a próxima parcela e o save legado reconcilia registros de patrocínio sem modificar o caixa existente.
- Pilotos contratados assumem os assentos em pista. P&D afeta o ritmo e a tolerância térmica. O acerto altera o comportamento dos carros da equipe.
- Retomada entre treinos, após Sprint registrada e a partir do grid final. Controles de estratégia permanecem montados enquanto a corrida atualiza o painel.
- Pista seca exige parada concluída e dois compostos secos distintos. Sprint admite estratégia sem parada.
- Saída acessível com mouse e toque, abertura pulável desde a primeira tela, janela com layout para retrato e paisagem. Bandeiras locais de Unicode mais siglas, sem CDN de países.
- Simulação ociosa sem animação contínua e ranking com cálculo de tráfego compartilhado por atualização. Vídeo com carregamento sob demanda.
- Testes automatizados de motor e navegador. Relatório comercial e técnico em `docs/AUDITORIA-v4.2.md`.
