# F1 Vale Gold Edition · v4.7.0

Edição aprimorada para teste local, com gestão de equipe, engenharia, fim de semana e corrida 2D integrados. Consulte [Carreira contínua](docs/CARREIRA-v4.6.md), [Calibração F1 2026](docs/CALIBRACAO-v4.4.md), [Modelo de simulação](docs/SIMULACAO-v4.3.md), [Changelog](CHANGELOG.md) e [Auditoria da edição anterior](docs/AUDITORIA-v4.2.md).

## Jogar localmente

Extraia o ZIP. Abra um terminal na pasta que contém `index.html`. Com Python 3 instalado, execute:

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

Abra [http://127.0.0.1:8080](http://127.0.0.1:8080) no navegador e clique em **Pular abertura** ou **Iniciar**. No Windows, se `python` não estiver no PATH, use `py -3` no lugar de `python`. O projeto estático usa JavaScript ES Modules e CSS nativo, sem compilação, instalação de dependências de produção ou serviços externos para jogar.

O save é local ao navegador e ao endereço do jogo. Para trazer uma carreira de outra versão ou outro endereço, exporte o JSON na versão anterior e importe-o no menu. O botão **Continuar** usa o backup automaticamente se o save principal estiver corrompido. Em corrida ou Sprint, **Pausar** e **Sair e salvar** gravam o ponto atual. A corrida também pausa e grava quando o navegador avisa que a página foi ocultada. Ao voltar, o botão **Continuar** retoma a simulação. Treino e classificação retomam a partir dos marcos concluídos.

## Jogar no celular

No celular, abra o endereço HTTP em um navegador moderno. Para testar em casa, conecte o computador e o celular à mesma rede Wi-Fi. No computador, execute `python -m http.server 8080 --bind 0.0.0.0` na pasta do jogo. No celular, abra `http://IP-DO-COMPUTADOR:8080`. A rede e o firewall precisam permitir conexões locais. Use esse modo em rede privada. Em computador, o acesso local continua em `http://127.0.0.1:8080`.

Na carreira, use **Painel**, **GP**, **Equipe** e **Mais**. O botão superior indica a ação que faz o calendário progredir.

- **Pista** mostra o mapa, a posição, a velocidade, a marcha e a diferença para o carro à frente. **Seguir piloto** aproxima o mapa do carro selecionado.
- Na barra inferior, toque em **Iniciar**, **Pausar** ou **Continuar**. O seletor **1×** altera a velocidade do relógio. Em corrida ou Sprint, **Box** abre a escolha de pneu e pede confirmação. Se a ordem estiver pendente, abra **Box ✓** para cancelá-la.
- Em **Estratégia**, troque de piloto, defina o ritmo e abra **Ajustes finos** para motor, ERS e programação de box. Durante treinos e classificação, **Enviar à pista** libera o carro. **Telemetria ao vivo** abre os dados detalhados. **Tempos** mostra a classificação e permite selecionar outro piloto.
- Depois da sessão, abra **Telemetria** na carreira para comparar os carros com uma volta medida da F1 2026. A linha tracejada representa a referência histórica. Exporte o CSV das voltas simuladas, incluindo marcha e RPM.

## Verificação e manutenção

- Motor e validação de JavaScript, com Node.js 22 ou posterior. Execute `node --check app.js`, `node --check career-storage.mjs`, `node --check engine.mjs`, `node --check live-weekend.mjs` e `node --test tests/*.test.mjs`.
- Navegador. Com Playwright para Python e Chromium instalados, inicie um servidor na porta 8099, depois execute `python tests/browser-smoke.py` e `python tests/browser-season.py` (aponte `F1_TEST_URL` para a porta em uso). Use `F1_TEST_URL` para apontar para outra porta e `CHROMIUM_PATH` para indicar outro executável. O parâmetro `?qa` acelera o relógio para a automação.
- Com Chromium e WebKit instalados no Playwright, execute também `python tests/browser-mobile-gp.py`. O teste usa perfis de toque Pixel 7 e iPhone 13 em Linux e cobre as 58 voltas em Albert Park, troca de composto, paisagem e retrato, pausa, recarga e pódio. Os perfis emulam a navegação móvel. A validação em aparelhos físicos segue pendente.
- O teste de motor simula resultados e contabilização de 23 etapas e seis Sprints. O teste de navegador cobre GP e Sprint completos, retomada de corrida, gráfico e CSV, importação e exportação, comandos de estratégia, retrato e paisagem. O teste de física cobre velocidade integrada, aderência, combustível, setores, intervalos e penalidades. A calibração verifica as 23 pistas com uma volta de ajuste e uma de controle em cada local.
- A entrada do jogo está em `index.html`, as telas de gestão em `app.js`, as regras da carreira em `engine.mjs`, a transmissão em `live-weekend.mjs` e os dados em `data/`.
- O pacote inclui os assets do projeto e exclui o histórico Git, saves de teste, caches e ferramentas instaladas. A carreira começa em 2026 e segue sem uma última temporada programada. A bandeirada final arquiva o campeonato e grava o ano seguinte automaticamente. O histórico fica em **Mais → Equipe e mercado → Carreira**. Esta edição com dados OpenF1 é para uso não comercial. A distribuição comercial depende de autorizações para as referências, marcas e demais materiais descritos no aviso de assets.

## Publicar no GitHub Pages

1. Crie um repositório e envie todo o conteúdo desta pasta para a raiz da branch principal.
2. No GitHub, abra **Settings > Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, a branch principal e a pasta `/ (root)`.
4. Salve e aguarde o endereço publicado.

## O que está jogável

- Criação de diretor e escolha entre as 11 equipes da temporada 2026.
- 22 titulares oficiais, Yuki Tsunoda no mercado/reserva e revelações fictícias separadas.
- Overall pesquisado e documentado, sem persistir pontos ou posição de campeonato.
- Gestão de pilotos, staff, contratos, salários, rescisões, moral e fadiga.
- Negociação de patrocínios, exclusividade, campanhas e valor de marca.
- Caixa, forecast departamental, teto de custos versionado e auditoria.
- Conselho, metas, confiança, demissão, propostas e continuidade da carreira.
- Calendário diário que para automaticamente quando chega o fim de semana de corrida.
- Metas contratuais, revisões trimestrais, advertências, demissão e propostas em janelas do mercado.
- Central de e-mails com Vale e funcionários originais de engenharia, mecânica, finanças, marketing, direção esportiva, RH e clima.
- Save local, backup, exportação, importação e migração.
- Arquivo visual com os 110 assets fornecidos, renomeados e otimizados.
- Abertura em vídeo com áudio após o toque/clique inicial.
- Interface móvel em retrato e paisagem, com acesso ao menu sem reprodução obrigatória do vídeo.
- P&D em aerodinâmica, chassi, unidade de potência e confiabilidade.
- Capacidade da fábrica, custos, duração e ganhos persistidos dos projetos.
- Calendário oficial 2026 com 23 etapas, bandeiras dos países e traçados 2D próprios.
- TL1, TL2 e TL3 ao vivo, com envio e recolhimento dos dois pilotos e acerto durante a sessão.
- Classificação completa em Q1, Q2 e Q3, eliminações e grid de 22 carros.
- Corrida 2D ao vivo com classificação estilo TV e escalas 1×, 2×, 4× e 8×.
- Torre de tempos com bandeira/nacionalidade, diferença em segundos ou voltas, indicação de box e status DNF.
- Direção de prova com bandeiras verde, amarela, vermelha, preta e branca e quadriculada, além de Safety Car e Virtual Safety Car.
- Acidentes, falhas mecânicas, abandonos, limites de pista, investigações e penalidades com consequências esportivas.
- Estratégia individual de ritmo, motor, composto, janela de box e pit stop manual.
- Combustível em kg, ERS em MJ, aerodinâmica ativa simplificada, tráfego, temperaturas e danos alteram o ritmo e a confiabilidade em tempo real.
- Relógio de corrida em 1× e avanço em 2×, 4× ou 8×.
- Estratégias de uma, duas ou três paradas; parada obrigatória em prova seca e dois compostos.
- Pit stop contabiliza entrada, serviço e saída, com perda diferente por circuito e serviço conforme equipe/mecânicos.
- Seis fins de semana Sprint integrados, com classificação Sprint, prova curta, pontos próprios e continuidade para a classificação do GP.
- Rádio da equipe e alertas de engenharia, clima, direção de prova e box durante a corrida.
- Clima dinâmico, pista molhada, temperatura de pista/pneu, cinco compostos e decisões com efeito direto no ritmo.
- Pódio com fotos oficiais, troféus persistidos e histórico do resultado.
- Classificações acumuladas de pilotos e construtores.
- Identidade visual por escuderia e opções de escala de texto, alto contraste e redução de animações.
- O calendário segue as 23 etapas em ordem. O fim de semana só é liberado na data marcada.

## Assets oficiais

Retratos reais dos pilotos e logotipos das equipes e dos patrocinadores foram obtidos da página oficial da Fórmula 1, incorporados ao pacote e documentados em `data/official-media-manifest.json`. As imagens e marcas são propriedade de seus respectivos titulares e aparecem em contexto editorial de uma simulação fictícia, sem afiliação ou endosso. O jogo não cria imitações de pilotos ou marcas oficiais.

## Escopo

As etapas de gestão e corrida compartilham o mesmo save migrável. O último GP encerra o ano e grava o próximo assim que o resultado é registrado. Revise os vencimentos nas etapas finais em **Equipe**. A pré-temporada mostra o balanço de caixa, a meta do conselho e as mudanças no grid.
