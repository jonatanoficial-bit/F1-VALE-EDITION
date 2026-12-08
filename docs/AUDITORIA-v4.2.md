# Auditoria do F1 Vale Gold Edition

8 de dezembro de 2026 · Versão auditada v4.1.0 · Branch `main` · Commit `1afb2eb1edf7475d6e87aa28316766a37ada9685`

## Diagnóstico

**Classificação inicial: alpha jogável, com temporada completa no calendário e bloqueio comercial de direitos.** Simulador individual de direção de equipe para navegador, em PT-BR. A proposta é combinar decisões de escritório com a execução da estratégia na pista 2D. A versão auditada já oferece 11 equipes, 22 assentos, 23 GPs, seis etapas Sprint, contratos, negociações, e-mails, P&D, classificações, clima, paradas e troféus. A trajetória termina na temporada-base 2026.

O jogador começa escolhendo uma equipe e um diretor. Lê o conselho e a engenharia, aloca caixa, contrata pessoas e avança o calendário. Em pista, administra dois carros, escolhe o composto e intervém em ritmo, ERS e parada. Recebe pontos, reputação, confiança e troféus. O diferencial é o vínculo entre gestão e intervenção em tempo real. O grid fixo e a desconexão de P&D na versão-base enfraqueciam esse vínculo.

A primeira sessão envolve três avanços sem corrida antes da chegada ao GP. O tutorial por e-mail ajuda a dar contexto. Um objetivo explícito de classificação ou de parada em cada fim de semana ainda ajudaria a ensinar a estratégia. O clima, os Sprints e as diferenças entre circuitos dão variedade. Fora da pista, os avisos diários se repetem e decisões de longo prazo têm pouca visibilidade. A carreira preserva reputação, projetos, resultados e propostas, mas carece de transição entre temporadas, renovação econômica anual e objetivos de domínio pós-campeonato. Sem telemetria de uso ou sessões com jogadores, duração e retenção permanecem indeterminadas.

O projeto é estático, com entrada em `index.html`, telas em `app.js`, regras da carreira em `engine.mjs`, simulação e transmissão em `live-weekend.mjs`, dados em `data/` e 151 arquivos de assets rastreados. Sem dependências de produção instaláveis, contas, backend, pagamentos, multiplayer ou telemetria própria observados. Não há build compilado, script de build, lockfile ou suíte de testes no commit-base. Os scripts citados em documentos históricos não estão no checkout. A versão 4.2 acrescenta regressão automatizada. Auditoria de credenciais por nome de arquivos rastreados e inspeção das integrações de rede do código não encontrou configuração secreta de runtime.

## Evidência, impacto e prioridade

| Gravidade e prioridade | Evidência no original | Impacto e risco | Dependência, esforço e critério de aceite |
| --- | --- | --- | --- |
| **Bloqueador · P0** | `ASSET-NOTICE.md` atribui retratos e logotipos ao site e CDN da Fórmula 1. O projeto exibe marcas, patrocinadores, vídeo de abertura e nomes de pilotos. Os manifests registram a origem. | Publicação comercial fica condicionada à comprovação de direitos. | Titulares e revisão jurídica. Alto. Registrar autorização territorial/comercial ou substituir cada item afetado, inclusive título, vídeo e materiais de loja. **Em aberto.** |
| **Crítico · P0** | Com a chave principal corrompida e cópia válida no navegador, o menu desabilitava Continuar. JSON sem forma de carreira podia passar por partes da migração e falhar tarde. | Perda de acesso à carreira, importações descontroladas e erros de persistência. | `engine.mjs`, `career-storage.mjs`, `app.js`. Médio. Recuperar cópia compatível, preservar o progresso anterior em uma gravação que falhe e informar erro de importação. **Corrigido para os cenários testados.** |
| **Alto · P1** | Yuki Tsunoda assinou no teste-base e o grid de 22 pilotos manteve o titular anterior. O ritmo do jogador usava o nível estático da equipe. | Decisões de elenco e fábrica perdem efeito prático. | `live-weekend.mjs`, `engine.mjs`. Médio. Inserir os dois titulares atuais no grid sem duplicatas, ligar evolução ao ritmo e usar o acerto do jogador só nos seus carros. **Corrigido.** |
| **Alto · P1** | À taxa de 1440 × 900 o cabeçalho tinha cinco itens em quatro colunas. A faixa de patrocinadores interceptou o clique de saída. O painel de corrida recriava os controles a cada pintura. | Saída inacessível pelo ponteiro e dificuldade em controlar a estratégia no calor da corrida. | `styles.css`, `live-weekend.mjs`. Médio. Saída acionável, foco preservado na torre e campos estáveis com a simulação em andamento. **Corrigido.** |
| **Alto · P1** | A etapa 23 era selecionável no dia 1. Um circuito podia ser carregado novamente pelo calendário. Com corrida já pontuada, o botão de rever voltava a abrir TL1. | Progressão interrompida, inconsistência de classificação e risco de repetição de pontos. | `engine.mjs`, calendário e resumo. Médio. Exigir o GP corrente para avançar, guardar resultado e impedir dupla pontuação ou encerramento duplicado. **Corrigido.** |
| **Alto · P1** | Em um contrato de US$ 1 mi com entrada de US$ 300 mil, a v4.1 lançou US$ 14 mil no segundo fechamento, mas deixou `paymentsReceived` em US$ 300 mil. | Caixa inflado com o tempo, relatório e balanço incoerentes. | `engine.mjs`, forecast. Médio. Atualizar saldo a cada parcela, respeitar valor anual e recuperar o registro legado sem reescrever caixa. **Corrigido.** |
| **Alto · P1** | A regra seca verificava apenas o contador de parada, que avançava ao entrar no box. O segundo composto podia repetir o inicial. | Estratégia anunciada difere da regra efetiva. | Simulação e resultado. Médio. Exigir serviço concluído e dois compostos secos distintos em GP sem pista molhada, sem aplicá-lo a Sprint. **Corrigido.** |
| **Médio · P2** | O vídeo preparava download na abertura, e a torre buscava bandeiras externas. Celular em retrato recebia um bloqueio de orientação. | Dependência de rede e primeira sessão frágil em tela pequena. | HTML, CSS e transmissão. Médio. Abrir menu sem carregar vídeo, jogar o fluxo inicial em ambos os formatos de tela e não requisitar bandeiras de terceiros. **Corrigido nos fluxos testados.** |
| **Médio · P2** | Semana e reputação avançam, mas o mercado, as projeções, o caixa herdado em transferências e os contratos plurianuais não fecham um ciclo econômico completo. | Carreira longa depende de repetição e as mudanças de equipe confundem de quem é o patrimônio. | Modelo de dados, regras da temporada e migração. Alto. Avançar para segunda temporada com contratos/caixa por equipe e objetivos revisados. **Em aberto.** |
| **Médio · P2** | Direção de prova reduz ritmo e exibe mensagem de proibição de ultrapassagem. O cálculo de posições segue a progressão dos carros em neutralização. | Mensagem pode divergir da classificação real. | Motor e casos de regulamento. Médio. Simular ordenação e delta em neutralização com testes de incidentes. **Em aberto.** |
| **Médio · P2** | Textos em PT-BR distribuídos por HTML, JS e dados. Controles por mouse, toque e teclado com limitações na transmissão. | Barreira de adoção internacional, sala de TV e gamepad. | Catálogo de textos, revisão humana e QA. Alto. Cobrir navegação por teclado/leitor, controles físicos, EN/ES e testes de legibilidade. **Parcial.** |
| **Baixo · P3** | Código longo com HTML de várias telas no mesmo arquivo e políticas de negócio misturadas à pintura do DOM. | Dificulta manutenção, testes e localização. | Regressão existente e extração incremental. Médio. Modularizar por fluxo, mantendo compatibilidade de save e navegação. **Parcial.** |

### Notas da linha de base

Notas de julgamento técnico de 0 a 5. Percentuais seguem a matriz do PDF.

| Dimensão | Peso | Nota | Evidência |
| --- | ---: | ---: | --- |
| Gameplay | 15% | 3,0 | Gestão e transmissão jogáveis, mas elenco/P&D desconectados na base. |
| Progressão e retenção | 15% | 2,5 | Conselho, reputação e troféus, com uma única temporada e poucas metas intermediárias. |
| Conteúdo e duração | 10% | 3,5 | 23 GPs, seis Sprints, 11 equipes e 22 assentos. Variações de uma temporada. |
| UX e apresentação | 10% | 2,5 | Identidade clara e boxes detalhados. Saída bloqueada e controles instáveis. |
| Estabilidade e arquitetura | 15% | 2,0 | Abre via HTTP. Backup não recuperava, calendário permitia saltos e sem suíte atual. |
| Performance e compatibilidade | 10% | 2,5 | Site sem runtime adicional. Vídeo pesado na abertura, DOM refeito e orientação forçada. |
| Plataforma e publicação | 10% | 1,0 | Site estático funcional. Sem pacote PC ou integração de console. |
| Comercial e posicionamento | 10% | 1,5 | Proposta identificável, com riscos de licenciamento e sem validação com público. |
| Localização e acessibilidade | 5% | 2,0 | PT-BR, contraste e movimento. Sem EN/ES, gamepad ou auditoria de leitor de tela. |
| **Ponderada** | **100%** | **2,33 / 5** | **Compilação comercial condicionada aos direitos de distribuição.** |

## Avaliação comercial

**Público provável.** Quem gosta de gestão de automobilismo, engenharia e estratégia de boxe, incluindo jogadores brasileiros que preferem texto e decisões táticas a dirigir com volante. O primeiro teste externo deve medir conclusão do tutorial, chegada à pista, execução de uma parada, conclusão do primeiro GP, retorno para a segunda etapa e compreensão de metas de caixa.

**Posicionamento a validar.** Simulador de equipe focado em decisões de boxe em tempo real com vista 2D e preparação entre etapas. Referências de design para pesquisa incluem Motorsport Manager e a série F1 Manager. Como hipótese de formato, uma demo curta em PC e posteriormente uma compra única favorecem o produto individual. Conteúdo de temporadas futuras depende de qualidade, custo de produção e direitos. Preço, receita, conversão e procura ainda exigem dados próprios ou pesquisa comparável.

**Economia.** P&D, salários, operação e rescisões são sumidouros. Adiantamentos, parcelas e eventos são fontes. Com Mercedes, diretor executivo, oferta de três anos e ativação 100, a varredura de propostas de US$ 1 mi até o valor-base, em passos de US$ 100 mil, encontrou máximos aceitos de US$ 13,8 mi para Pirelli, US$ 11,4 mi para DHL, US$ 14,2 mi para AWS e US$ 8,8 mi para Aramco. É um teste da melhor proposta individual simulada, com marca inicial, e não uma previsão da receita média. Revisar custo de ativação, benefícios reais e cadência de pagamentos junto de uma futura segunda temporada. Evitar recompensas por presença diária ou monetização que mude a competição.

### Rotas de distribuição

| Aspecto | PC e Steam | Xbox e Xbox Cloud Gaming |
| --- | --- | --- |
| Hoje | Site estático de navegador. Compatibilidade comprovada somente no Chromium Linux e emulação de tamanho de tela. | Sem build executável para console, gamepad, interface de TV ou integração Xbox. |
| Engenharia | Empacotar runtime desktop. Testar instalação, atualização, offline, armazenamento por perfil, DPI, 16:9/ultrawide e controles. Avaliar Steam Input, Steam Cloud e conquistas conforme utilidade. | Avaliar um port e um runtime compatíveis, implementar controle integral, área segura e leitura a distância, suspensão/retomada, serviços e saves conforme os requisitos aplicáveis. |
| Distribuição | Conta Steamworks, direitos, página de loja, survey de conteúdo, build/depot, checklist e revisão aplicáveis. | Onboarding de parceiro, validação do caminho ID@Xbox, requisitos GDK, testes/certificação e autorização de distribuição. Disponibilidade na nuvem depende de elegibilidade e acordo no ecossistema. |
| Esforço e sequência | Médio a alto. Teste web privado primeiro. Depois, considerar PC/Steam se a validade comercial for demonstrada e os direitos forem resolvidos. | Alto. Reservar para quando hardware, acesso de parceiro, orçamento e evidência de demanda justificarem o port. |

Fontes oficiais consultadas em 8 de dezembro de 2026. Confirmar as regras no momento da submissão. [Steamworks — Release Process](https://partner.steamgames.com/doc/store/releasing) · [Microsoft GDK](https://learn.microsoft.com/en-us/gaming/gdk/) · [ID@Xbox](https://www.xbox.com/en-US/developers/id) · [Xbox Cloud Gaming](https://www.xbox.com/en-US/cloud-gaming)

### Preparação de loja após resolver os direitos

- Texto de trabalho. “Assuma a direção de uma equipe de automobilismo. Prepare dois carros na fábrica, cuide do caixa e tome as decisões de ritmo, pneus e boxe enquanto o GP acontece em 2D.”
- Tags a validar na loja. Gestão, Simulação, Estratégia, Automobilismo, 2D, Um Jogador.
- Roteiro de demonstração. Abrir com uma decisão de contratação ou P&D, mostrar classificação e largada, escolher composto em mudança de clima, executar a parada e fechar com resultado e campeonato.
- Produzir capturas do centro de comando, P&D, grid, box sob chuva, pódio e classificação. Gravar com build licenciado e preencher ficha de idiomas, acessibilidade, classificação etária, avisos de conteúdo, suporte e privacidade. Estabelecer requisitos mínimos por medição em hardware de referência.
- Antes de submissão, validar direitos do nome e das imagens, persistência durante upgrades, distribuição de assets, crash logs, política de privacidade, instalação offline e regras da loja.

## Roadmap e aceite

| Etapa | Entrega | Dependências e aceite | Esforço |
| --- | --- | --- | --- |
| 0 · Diagnóstico | Congelar commit e reproduzir falhas em navegador. | Acesso de leitura, ZIP íntegro e relatório. **Concluída.** | Baixo |
| 1 · Estabilidade e jogo | Corrigir save, economia, progressão do calendário, grid, P&D, estratégia, navegação e carregamento. Validar a edição 4.2.0. | Regressões de motor e navegador, documentação e ZIP executável após extração. **Concluída.** | Médio |
| 2 · Carreira e ritmo | Expandir objetivos de corrida e pós-temporada, rever economia, decisões e contratos. | Especificação de continuidade, testes multi-temporada e sessões observadas de primeiro GP. **Pendente.** | Alto |
| 3 · Validação comercial | Resolver licenças e validar interesse em demo; confirmar rota PC/Steam. | Licenças, roteiro, materiais, testes em hardware real, métricas e decisão de publicação. **Pendente.** | Alto |
| 4 · Port Xbox | Definir port e verificar elegibilidade para eventual nuvem. | Acesso de parceiro, SDK, hardware, análise de custo e certificação. **Pendente.** | Alto |

## Homologação da v4.2.0

- **Pronto para teste local**. Abertura via HTTP, gestão, carreira, fim de semana padrão e Sprint, grid, estratégia, pódio e campeonato.
- **Com ressalvas**. O save grava o acerto, o treino concluído, o resultado da Sprint e o grid final. Sair no meio de uma sessão reinicia a sessão em andamento na próxima abertura. Q1 e Q2 ainda não têm checkpoint próprio. O armazenamento está vinculado à origem do navegador. Importação usa JSON, até 4 MiB. Uma instalação em outro endereço começa com armazenamento separado.
- **Validado na automação**. Sete testes de motor, incluindo pontuação e transição de 23 GPs e seis Sprints com resultados de teste. Chromium no desktop e dimensões móveis para os fluxos descritos no README. A cobertura do motor de campeonato não equivale a correr os 23 GPs ao vivo.
- **Validação externa pendente**. Desempenho e consumo em dispositivos físicos, áudio da abertura em diferentes codecs e navegadores, gamepad, leitor de tela, localização EN/ES, revisão legal e playtests de retenção. Sem requisitos mínimos publicados.
- **Bloqueador comercial**. Direitos de redistribuição comercial e materiais da loja. Os assets existentes foram mantidos no pacote para teste privado do projeto.
