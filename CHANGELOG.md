# Changelog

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
