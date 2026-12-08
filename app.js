import { activeObjective, contractExpires, expiringContracts } from "./career-cycle.mjs";
import { F1_TRACKS } from "./data/f1-calibration-2026.mjs";
import { CIRCUITS_2026, DEVELOPMENT_AREAS, DRIVERS_2026, NAV_ITEMS, TEAM_THEMES } from "./data/game-data.mjs";
import { acceptCareerOffer, advanceDay, budgetUsedPercent, createCareer, launchCampaign, money, nextGrandPrix, nextSponsorIncome, payroll, raceTarget, rankStandings, renewPerson, renewSponsor, signDriver, signSponsor, signStaff, sponsorAnnual, staffAverage, startDevelopment, updateBudgets, updateSetup } from "./engine.mjs";
import { mountLiveWeekend } from "./live-weekend.mjs";
import { paintReportCharts, referenceSummary, reportHtml, telemetryCsv } from "./telemetry-report.mjs";
import { MAX_SAVE_BYTES, parseCareer, readCareer, writeCareer } from "./career-storage.mjs";

let state=null,activePage="overview",assetManifest=[],liveController=null;
const $=s=>document.querySelector(s),intro=$("#intro"),introVideo=$("#intro-video"),menu=$("#menu"),app=$("#app"),liveWeekend=$("#live-weekend"),content=$("#content"),careerDialog=$("#career-dialog"),actionDialog=$("#action-dialog");
const esc=(v="")=>String(v).replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
const initials=n=>n.split(/\s+/).slice(0,2).map(p=>p[0]).join("").toUpperCase();
const formatDate=v=>new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(v));
const mediaSlug=v=>String(v).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const officialMedia=(kind,name)=>`assets/official/${kind}-${mediaSlug(name)}.webp`;
const meter=(v,t="")=>`<div class="meter ${t?`meter--${t}`:""}"><span style="--value:${Math.max(0,Math.min(100,v))}%"></span></div>`;
const hero=(title,subtitle,image,extra="")=>`<header class="page-hero" style="background-image:url('${image}')"><div class="page-hero__content"><div><p class="eyebrow">TEAM HQ · SEMANA ${state.week}</p><h1>${title}</h1><p>${subtitle}</p></div>${extra}</div></header>`;
function loadLocal() {
  try {
    return readCareer(window.localStorage);
  } catch {
    return { career: null, unavailable: true };
  }
}
function saveLocal(message = "Carreira salva.") {
  if (!state) return false;
  try {
    state = writeCareer(window.localStorage, state);
  } catch {
    toast("Falha ao gravar neste navegador. Exporte o save antes de sair.", true);
    return false;
  }
  if (message) toast(message);
  return true;
}
function refreshMenu() {
  const { career, recovered, invalid, unavailable } = loadLocal();
  const button = $("#continue-career");
  button.disabled = !career;
  button.textContent = career ? `Continuar · ${career.season}` : "Continuar";
  $("#save-status").textContent = career
    ? `${recovered ? "Cópia de segurança disponível · " : ""}${career.manager.name} · ${career.team.shortName} · ${formatDate(career.updatedAt)}`
    : unavailable ? "Armazenamento local indisponível" : invalid ? "Save local inválido. Importe uma cópia." : "Nenhuma carreira salva";
}
function showMenu(){intro.hidden=true;app.hidden=true;liveWeekend.hidden=true;menu.hidden=false;window.scrollTo(0,0);refreshMenu()}function showApp(){intro.hidden=true;menu.hidden=true;liveWeekend.hidden=true;app.hidden=false;window.scrollTo(0,0);renderApp()}
const navigation = [
  ["Equipe e mercado", ["people", "sponsors", "career"]],
  ["Engenharia", ["engineering", "car", "telemetry"]],
  ["Paddock", ["championship", "board", "inbox", "finances"]],
  ["Preferências e conteúdo", ["settings", "archive", "roadmap"]],
];
const navLabels = { ...Object.fromEntries(NAV_ITEMS), people: "Mercado", inbox: "E-mails", roadmap: "Sobre o jogo" };

function nextAction() {
  if (state.status !== "employed") return "Ver propostas";
  if (state.technical.weekend.raceResult) {
    return "Próximo GP";
  }
  return state.calendar.raceDue ? "Ir para o GP" : "Avançar dia";
}

function renderApp() {
  app.dataset.round = state.technical.weekend.round;
  const teamKey = state.team.id.replace("team-2026-", "");
  const theme = TEAM_THEMES[teamKey] || TEAM_THEMES.mercedes;
  app.dataset.team = teamKey;
  app.style.setProperty("--team-primary", theme.primary);
  app.style.setProperty("--team-accent", theme.accent);
  app.style.setProperty("--team-contrast", theme.contrast);
  document.documentElement.style.fontSize = `${state.preferences?.fontScale || 100}%`;
  document.body.classList.toggle("high-contrast", !!state.preferences?.highContrast);
  document.body.classList.toggle("reduce-motion", !!state.preferences?.reducedMotion);
  $("#team-short").textContent = state.team.shortName;
  $("#manager-line").textContent = `${state.season} · Dia ${state.calendar.day}`;
  $("#team-logo").src = officialMedia("team", state.team.name);
  $("#team-logo").alt = `Logotipo ${state.team.name}`;
  $("#top-metrics").innerHTML = `<div class="top-metric"><span>Caixa</span><strong>${money(state.cash)}</strong></div>
    <div class="top-metric"><span>Conselho</span><strong>${state.boardConfidence}%</strong></div>`;
  $("#advance-day").textContent = nextAction();
  $("#main-nav").innerHTML = NAV_ITEMS.map(([id,label]) =>
    `<button class="nav-button ${id===activePage?"is-active":""}" data-page="${id}" ${id===activePage?'aria-current="page"':""}>${label}</button>`).join("");
  $("#mobile-link-groups").innerHTML = navigation.map(([title,pages]) => `<details class="mobile-link-group" ${pages.includes(activePage)?"open":""}>
    <summary>${title}</summary><div>${pages.map(id=>`<button type="button" data-page="${id}">${navLabels[id]}</button>`).join("")}</div></details>`).join("") +
    '<details class="panel-disclosure"><summary>Arquivo da carreira</summary><div class="menu-file-actions"><button data-action="save">Salvar agora</button><button data-action="export">Exportar save</button><button data-action="menu">Voltar ao menu</button></div></details>';
  for (const button of app.querySelectorAll(".mobile-nav [data-page]")) {
    if (button.dataset.page === activePage) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  }
  const pages = { overview, inbox, people, contracts, sponsors, finances, board, engineering, car, weekend,
    telemetry, championship, career, settings, archive, roadmap };
  content.innerHTML = (pages[activePage] || overview)();
  refreshReportCharts();
}
const weeklyNet=()=>Math.round(nextSponsorIncome(state)-payroll(state)/52-Object.values(state.budgets).reduce((a,b)=>a+b,0)/52);
function prepCard() {
  const goal = activeObjective(state);
  if (!goal) return "";
  const status = { earned: "Bônus recebido", missed: "Encerrada", open: goal.achieved ? "Pronta" : "Em aberto" }[goal.status];
  return `<section class="prep-card" aria-label="Meta entre GPs">
    <div class="prep-card__heading"><span>Meta entre GPs</span><b>${status}</b></div>
    <h2>${goal.title}</h2>
    <p>${goal.type==="finance" ? `Chegue ao GP com ${money(goal.reserve)} em caixa.` : goal.description}</p>
    <div class="prep-card__footer"><strong>${goal.status==="missed"?"Bônus não recebido":`+${money(goal.reward)}`}</strong>
    ${goal.status==="open"&&!goal.achieved?`<button type="button" data-page="${goal.page}">${goal.action}</button>`:""}</div>
  </section>`;
}
function seasonCard() {
  const brief = state.seasonBrief;
  if (!brief || brief.year !== state.season) return "";
  return `<details class="panel-disclosure season-brief">
    <summary>Balanço de ${brief.previousYear} <span>P${brief.position}</span></summary>
    <dl class="season-data">
      <div><dt>Meta ${state.season}</dt><dd>P${state.seasonPlan.position} em construtores</dd></div>
      <div><dt>Orçamento recebido</dt><dd>${money(brief.funding)}</dd></div>
      <div><dt>Custos da entressafra</dt><dd>${money(brief.winterCosts)}</dd></div>
      <div><dt>Pesquisa</dt><dd>+${brief.researchGrant} pontos</dd></div>
    </dl>
    ${brief.newRules?"<p>Novo regulamento. Parte do ganho aerodinâmico e dos projetos foi recalibrada.</p>":""}
    ${brief.departures.length?`<p>Saídas da equipe · ${brief.departures.map(esc).join(", ")}</p>`:""}
    ${brief.arrivals.length?`<p>Novos titulares · ${brief.arrivals.map(esc).join(", ")}</p>`:""}
    ${brief.retired.length?`<p>Aposentadorias · ${brief.retired.map(esc).join(", ")}</p>`:""}
    ${brief.moves.length?`<ul class="market-moves">${brief.moves.map(move=>`<li>${esc(move.name)} · ${esc(move.to)}</li>`).join("")}</ul>`:""}
  </details>`;
}

function renewalReminder() {
  const count = expiringContracts(state).length;
  if (state.technical.weekend.round < CIRCUITS_2026.length - 4 || !count) return "";
  return `<div class="season-reminder"><span>${count} ${count===1?"contrato vence":"contratos vencem"} após o último GP</span>
    <button type="button" data-page="contracts">Revisar</button></div>`;
}
function overview() {
  const w = state.technical.weekend;
  const next = Math.max(0, state.calendar.nextRaceDay - state.calendar.day);
  const preseason = state.seasonBrief?.year === state.season && w.round === 0 && !state.calendar.raceDue && !w.raceResult;
  const title = preseason ? `Pré-temporada ${state.season}` : w.circuit.grandPrix;
  const subtitle = preseason ? `Meta do conselho · P${state.seasonPlan.position}`
    : w.raceResult ? "Resultado registrado" : state.calendar.raceDue ? "Etapa disponível" : `Etapa ${w.round+1}/23 · em ${next} ${next===1?"dia":"dias"}`;
  return `<div class="career-home">
    <header class="career-hero" style="background-image:linear-gradient(90deg,#0a0d11f5,#0a0d1150),url('${state.team.background}')">
      <p class="career-hero__label">CENTRO DE COMANDO</p><h1>${esc(title)}</h1>
      <p>${subtitle}</p>
    </header>
    <dl class="career-stats"><div><dt>Temporada</dt><dd>${state.season}</dd></div>
      <div><dt>Caixa</dt><dd>${new Intl.NumberFormat("pt-BR",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:1}).format(state.cash)}</dd></div>
      <div><dt>Conselho</dt><dd>${state.boardConfidence}%</dd></div></dl>
    ${state.status!=="employed"?'<div class="warning">O vínculo com a equipe terminou. Consulte as propostas de carreira.</div>':""}
    ${prepCard()}
    ${preseason?seasonCard():renewalReminder()}
    ${state.tutorial?.active?`<details class="panel-disclosure"><summary>Primeiros passos</summary>
      <p>Prepare o carro e avance os dias até abrir o GP.</p><button class="button button--dark" type="button" data-action="finish-tutorial">Concluir guia</button>
    </details>`:""}
  </div>`;
}
function inbox() {
  const recent = state.inbox.slice(0, 12);
  const older = state.inbox.slice(12);
  const mail = message => `<details class="mail-compact ${message.read?"":"is-unread"}" data-mail="${esc(message.id)}">
    <summary><strong>${esc(message.title)}</strong><small>${esc(message.sector)} · Dia ${message.day || 1}</small></summary>
    <p>${esc(message.text)}</p></details>`;
  return `<header class="compact-page-heading"><h1>E-mails</h1><p>${state.inbox.filter(message=>!message.read).length} não lidos</p></header>
    <section class="compact-inbox">${recent.map(mail).join("")}</section>
    ${older.length?`<details class="panel-disclosure"><summary>Anteriores <span>${older.length}</span></summary>
      <section class="compact-inbox">${older.map(mail).join("")}</section></details>`:""}`;
}
content.addEventListener("toggle", event => {
  const mail = event.target;
  if (!mail.open || !mail.dataset.mail) return;
  const message = state.inbox.find(item => item.id === mail.dataset.mail);
  if (!message || message.read) return;
  message.read = true;
  mail.classList.remove("is-unread");
  const remaining = state.inbox.filter(item=>!item.read).length;
  content.querySelector(".compact-page-heading p").textContent = `${remaining} não lidos`;
  saveLocal("");
}, true);
function championship(){const drivers=rankStandings(state.championship.drivers),teams=rankStandings(state.championship.constructors);return `${hero(`CAMPEONATO ${state.season}`,`${state.championship?.rounds?.length||0} de ${CIRCUITS_2026.length} etapas concluídas`,"assets/media/cinematica-047.webp")}<section class="standings-grid"><div><div class="section-row"><h2>Pilotos</h2><span class="tag">PONTOS</span></div><div class="table-wrap"><table><thead><tr><th>#</th><th>Piloto</th><th>Equipe</th><th>Vitórias</th><th>Pts</th></tr></thead><tbody>${drivers.map((d,i)=>`<tr><td>${i+1}</td><td class="standing-driver">${DRIVERS_2026.some(driver=>driver.id===d.driverId)?`<img src="${officialMedia("driver",d.name)}" alt="">`:""}${esc(d.name)}</td><td>${esc(d.teamId)}</td><td>${d.wins}</td><td><b>${d.points}</b></td></tr>`).join("")}</tbody></table></div></div><div><div class="section-row"><h2>Construtores</h2><span class="tag">PONTOS</span></div><div class="table-wrap"><table><thead><tr><th>#</th><th>Equipe</th><th>Vitórias</th><th>Pts</th></tr></thead><tbody>${teams.map((t,i)=>`<tr><td>${i+1}</td><td class="standing-team"><img src="${officialMedia("team",t.name)}" alt="${esc(t.name)}">${esc(t.name)}</td><td>${t.wins}</td><td><b>${t.points}</b></td></tr>`).join("")}</tbody></table></div></div></section>`}
function settings(){const p=state.preferences;return `${hero("ACESSIBILIDADE","Ajuste a leitura e o movimento sem alterar a simulação.","assets/media/hq-controle-qualidade.webp")}<section class="grid grid--3"><article class="card setting-card"><h3>Tamanho do texto</h3><p>${p.fontScale}%</p><div><button class="button button--dark" data-action="font-scale" data-id="90">90%</button><button class="button button--dark" data-action="font-scale" data-id="100">100%</button><button class="button button--dark" data-action="font-scale" data-id="115">115%</button></div></article><article class="card setting-card"><h3>Alto contraste</h3><p>${p.highContrast?"Ativado":"Desativado"}</p><button class="button button--gold" data-action="toggle-contrast">Alternar</button></article><article class="card setting-card"><h3>Reduzir animações</h3><p>${p.reducedMotion?"Ativado":"Desativado"}</p><button class="button button--gold" data-action="toggle-motion">Alternar</button></article></section>`}
function avatar(p){return DRIVERS_2026.some(driver=>driver.id===p.id)?`<img class="official-avatar" src="${officialMedia("driver",p.name)}" alt="Foto oficial de ${esc(p.name)}">`:`<div class="person-avatar">${initials(p.name)}</div>`}
function personCard(p,action){return `<article class="card person-card">${avatar(p)}<div><h3>${esc(p.name)}</h3><div class="person-meta">${esc(p.role)} · ${esc(p.specialty||p.nationality||"")}</div><div class="person-stats"><span>Qualidade <strong>${p.rating}</strong></span><span>Potencial <strong>${p.potential||"—"}</strong></span><span>Salário <strong>${money(p.salary)}</strong></span></div></div><button class="button button--dark" data-action="${action}" data-id="${p.id}">${action==="hire"?"Negociar":"Renovar"}</button></article>`}
function people(){return `${hero("PESSOAS","Competência só produz resultado com salário, estrutura, fadiga e integração coerentes.","assets/media/cinematica-026.webp")}<div class="legal-note">Fotos reais carregadas de fontes públicas. Pilotos oficiais não usam avatares gerados.</div><div class="section-row"><h2>Pilotos titulares</h2><span class="tag">Equipe 2026</span></div><section class="grid grid--2">${state.team.drivers.map(p=>personCard(p,"renew")).join("")}</section><div class="section-row"><h2>Mercado de pilotos</h2><span class="person-meta">Oficiais disponíveis e revelações separadas</span></div><section class="grid grid--2">${(state.driverMarket||[]).map(p=>`<article class="card person-card">${avatar(p)}<div><h3>${esc(p.name)}</h3><div class="person-meta">${p.official?"Piloto oficial disponível":"Revelação criada"}</div><div class="person-stats"><span>Overall <strong>${p.rating}</strong></span><span>Potencial <strong>${p.potential}</strong></span><span>Salário <strong>${money(p.salary)}</strong></span></div></div><button class="button button--dark" data-action="driver-hire" data-id="${p.id}">Negociar</button></article>`).join("")}</section><div class="section-row"><h2>Organograma atual</h2><span class="tag">Média ${staffAverage(state)}</span></div><section class="grid grid--2">${state.team.staff.map(p=>personCard(p,"renew")).join("")}</section><div class="section-row"><h2>Mercado de staff</h2><span class="person-meta">Substituições geram rescisão e efeito de moral</span></div><section class="grid grid--2">${state.staffMarket.map(p=>personCard(p,"hire")).join("")||`<div class="empty">Mercado sem candidatos.</div>`}</section>`}
function contractRow(item, sponsor = false) {
  const extension = item.renewal;
  const salary = sponsor ? item.annualValue : item.salary;
  const expiration = contractExpires(state, item);
  return `<li class="contract-row">
    <div><strong>${esc(item.name)}</strong><small>${sponsor ? "Patrocinador" : esc(item.role)}${!sponsor && item.age ? ` · ${item.age} anos` : ""} · ${money(salary)}/ano</small>
      <span class="${expiration?"contract-expiring":""}">${extension ? `Renovado até ${extension.until}` : `Até ${item.contractUntil}`}</span></div>
    ${extension ? "" : `<button class="button button--dark" type="button" data-action="${sponsor?"renew-sponsor":"renew"}" data-id="${esc(item.id)}">Renovar<span class="visually-hidden"> ${esc(item.name)}</span></button>`}
  </li>`;
}
function contracts() {
  const people = [...state.team.drivers, ...state.team.staff];
  const items = [...people.map(item => [item, false]), ...state.sponsorContracts.map(item => [item, true])];
  const pending = items.filter(([item]) => contractExpires(state, item));
  const remaining = items.filter(([item]) => !contractExpires(state, item));
  return `<header class="compact-page-heading"><h1>Equipe e contratos</h1><p>Temporada ${state.season}</p></header>
    <section class="contract-panel"><h2>Vencem nesta temporada</h2>
      ${pending.length?`<ul>${pending.map(([item,sponsor])=>contractRow(item,sponsor)).join("")}</ul>`:'<p>Nenhum contrato a vencer.</p>'}
    </section>
    <details class="panel-disclosure"><summary>Outros vínculos <span>${remaining.length}</span></summary>
      <ul class="contract-list">${remaining.map(([item,sponsor])=>contractRow(item,sponsor)).join("")}</ul>
    </details>
    <details class="panel-disclosure"><summary>Contratar e negociar</summary><div class="menu-file-actions">
      <button type="button" data-page="people">Mercado</button><button type="button" data-page="sponsors">Patrocínios</button>
    </div></details>`;
}
const sponsorCard=(s,n=false)=>`<article class="card sponsor-card"><img class="sponsor-logo" src="${officialMedia("sponsor",s.name)}" alt="Logotipo oficial ${esc(s.name)}"><div class="sponsor-card__body"><div class="section-row" style="margin:0 0 8px"><h3>${esc(s.name)}</h3><span class="tag">${esc(s.sector)}</span></div><p class="person-meta">${esc(s.territory)} · exclusividade ${esc(s.exclusivity)}</p><strong style="font-size:24px">${money(s.annualValue)}</strong><p class="person-meta">Contrapartidas e ativações influenciam a aceitação. Sem desempenho automático.</p>${n?`<button class="button button--gold" data-action="sponsor" data-id="${s.id}">Contraproposta</button>`:`<span class="tag tag--good">Ativo · ${s.years} ano(s)</span>`}</div></article>`;
function sponsors(){return `${hero("PATROCÍNIOS","Capital de crescimento com metas, territórios e risco reputacional.","assets/media/cinematica-031.webp",`<button class="button button--gold" data-action="campaign">Campanha de marca</button>`)}<div class="legal-note">Marcas e logotipos reais são usados apenas nesta simulação fictícia de fã. Não há afiliação, contrato ou endosso das empresas exibidas.</div><div class="section-row"><h2>Contratos ativos</h2><span class="tag tag--good">${money(sponsorAnnual(state))}/ano</span></div>${state.sponsorContracts.length?`<section class="grid grid--2">${state.sponsorContracts.map(s=>sponsorCard(s)).join("")}</section>`:`<div class="empty">Nenhum patrocinador assinado.</div>`}<div class="section-row"><h2>Pipeline comercial</h2><span class="person-meta">Marcas reais · negociações simuladas</span></div><section class="grid grid--2">${state.sponsorPipeline.map(s=>sponsorCard(s,true)).join("")||`<div class="empty">Pipeline esgotado.</div>`}</section>`}
function finances(){const annual=Object.values(state.budgets).reduce((a,b)=>a+b,0);return `${hero("FINANÇAS","Caixa e teto de custos da temporada.","assets/media/hq-controle-qualidade.webp",`<button class="button button--gold" data-action="budget">Replanejar</button>`)}<section class="grid grid--4"><article class="card metric-card"><span>Caixa</span><strong>${money(state.cash)}</strong><small>Liquidez</small></article><article class="card metric-card"><span>Plano anual</span><strong>${money(annual)}</strong><small>Departamentos</small></article><article class="card metric-card"><span>Teto 2026</span><strong>${money(state.costCap.limit)}</strong><small>${money(state.costCap.spent)} realizado</small></article><article class="card metric-card"><span>Fluxo semanal</span><strong>${money(weeklyNet())}</strong><small>Previsão</small></article></section><div class="section-row"><h2>Orçamento por departamento</h2></div><section class="card">${Object.entries(state.budgets).map(([d,v])=>`<div class="budget-row"><strong>${d}</strong>${meter(v/360000)}<span>${money(v)}</span></div>`).join("")}</section><div class="section-row"><h2>Últimos lançamentos</h2></div><div class="table-wrap"><table><thead><tr><th>Semana</th><th>Categoria</th><th>Valor</th><th>Teto</th></tr></thead><tbody>${state.financialLog.slice(-10).reverse().map(i=>`<tr><td>${i.week}</td><td>${esc(i.category)}</td><td style="color:${i.amount>=0?"var(--good)":"var(--bad)"}">${money(i.amount)}</td><td>${i.includedInCap?"Incluído":"Excluído"}</td></tr>`).join("")}</tbody></table></div>`}
function goalCard(t){let v=t.id==="finance"?(state.cash>0?1:0):t.id==="staff"?staffAverage(state):sponsorAnnual(state),p=Math.min(100,v/t.target*100);return `<article class="card"><span class="tag ${p>=100?"tag--good":""}">${Math.round(p)}%</span><h3 style="margin-top:14px">${esc(t.label)}</h3>${meter(p,p>=100?"good":"")}</article>`}
function board(){return `${hero("CONSELHO","O conselho acompanha o caixa e a classificação de construtores.","assets/media/cinematica-014.webp")}<section class="grid grid--3"><article class="card metric-card"><span>Confiança</span><strong>${state.boardConfidence}%</strong>${meter(state.boardConfidence,state.boardConfidence<30?"bad":"good")}</article><article class="card metric-card"><span>Ambição</span><strong>${state.team.board.ambition}</strong>${meter(state.team.board.ambition)}</article><article class="card metric-card"><span>Paciência</span><strong>${state.team.board.patience}</strong>${meter(state.team.board.patience)}</article></section><div class="section-row"><h2>Metas do mandato</h2></div><p class="person-meta">Temporada ${state.season} · P${state.seasonPlan.position} em construtores</p><section class="grid grid--3">${state.team.targets.map(goalCard).join("")}</section><div class="section-row"><h2>Leitura política</h2></div><div class="warning ${state.boardConfidence<30?"danger":"success"}">${state.boardConfidence<30?"O conselho prepara um ultimato. Caixa negativo ou promessas quebradas podem encerrar o contrato.":"O mandato está estável. O conselho acompanha sustentabilidade, pessoas e receita."}</div>`}
function engineering(){const t=state.technical;return `${hero("ENGENHARIA","Projetos ocupam capacidade da fábrica, consomem o teto e melhoram o mesmo carro usado no GP.","assets/media/hq-escritorio-design.webp",`<span class="tag tag--good">${t.projects.length}/${t.factoryCapacity} projetos ativos</span>`)}<section class="grid grid--4">${DEVELOPMENT_AREAS.map(area=>`<article class="card development-card"><div class="development-card__image" style="background-image:url('${area.image}')"></div><div class="development-card__body"><p class="eyebrow">${esc(area.label)}</p><h3>Nível atual ${t.car[area.stat]}</h3><p class="person-meta">${money(area.baseCost)} · 4 pesquisa · ${area.duration} semanas</p><button class="button button--gold" data-action="develop" data-id="${area.id}" ${t.projects.some(p=>p.areaId===area.id)?"disabled":""}>${t.projects.some(p=>p.areaId===area.id)?"Em desenvolvimento":"Iniciar projeto"}</button></div></article>`).join("")}</section><div class="section-row"><h2>Projetos em andamento</h2><span class="tag">${t.researchPoints} pontos de pesquisa</span></div>${t.projects.length?`<section class="grid grid--2">${t.projects.map(p=>`<article class="card project-card"><h3>${esc(p.label)}</h3><p class="person-meta">Ganho previsto: +${p.expectedGain} · restam ${p.weeksRemaining} semana(s)</p><div class="project-progress"><span style="--progress:${((p.totalWeeks-p.weeksRemaining)/p.totalWeeks)*100}%"></span></div><small>O progresso avança junto com a semana da carreira.</small></article>`).join("")}</section>`:`<div class="empty">A fábrica está livre. Escolha uma área para iniciar o desenvolvimento.</div>`}`}
function car(){const t=state.technical,labels={aero:"Aerodinâmica",chassis:"Chassi",power:"Potência",reliability:"Confiabilidade"};return `${hero(`CARRO ${state.season}`,"O acerto modifica a adaptação ao circuito; as evoluções alteram o desempenho estrutural.","assets/media/gp-setup-carro.webp")}<section class="grid grid--2"><article class="card"><p class="eyebrow">PACOTE ATUAL</p><h2>Índice técnico ${Math.round(Object.values(t.car).reduce((a,b)=>a+b,0)/4)}</h2>${Object.entries(t.car).map(([key,value])=>`<div class="car-stat"><span>${labels[key]}</span>${meter(value)}<strong>${value}</strong></div>`).join("")}</article><article class="card"><p class="eyebrow">ACERTO DOS DOIS CARROS</p><form data-form="setup">${[["frontWing","Asa dianteira"],["rearWing","Asa traseira"],["suspension","Suspensão"],["brakeBalance","Balanço de freio"]].map(([key,label])=>`<label class="setup-control"><span>${label}</span><input type="range" name="${key}" min="0" max="100" value="${t.setup[key]}"><strong>${t.setup[key]}</strong></label>`).join("")}<button class="button button--gold">Salvar acerto</button></form></article></section><div class="section-row"><h2>Componentes concluídos</h2></div>${t.completedProjects.length?`<div class="table-wrap"><table><thead><tr><th>Projeto</th><th>Ganho</th><th>Semana</th></tr></thead><tbody>${t.completedProjects.map(p=>`<tr><td>${esc(p.label)}</td><td>+${p.expectedGain}</td><td>${p.completedWeek}</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Nenhuma evolução concluída nesta carreira.</div>`}`}
function trackSvg(c){return `<svg class="calendar-track" viewBox="0 0 1000 520" aria-label="Traçado de ${esc(c.name)}"><path d="${c.trackPath}"></path></svg>`}
function weekend() {
  const w = state.technical.weekend;
  const status = w.raceResult ? "Concluído" : state.calendar.raceDue ? "Pronto para começar" : "Em preparação";
  return `<header class="compact-page-heading"><h1>${esc(w.circuit.grandPrix)}</h1><p>Etapa ${w.round+1} de ${CIRCUITS_2026.length} · ${status}</p></header>
    <section class="gp-overview">
      ${trackSvg(w.circuit)}
      <div><h2>${esc(w.circuit.name)}</h2><p>${w.circuit.laps} voltas ${w.circuit.sprint?" · Sprint":""}</p>
      <p>Meta de corrida · <strong>P${raceTarget(state)}</strong></p></div>
    </section>
    ${!w.raceResult?prepCard():`<details class="panel-disclosure" open><summary>Resultado</summary><div class="table-wrap">
      <table><thead><tr><th>Pos.</th><th>Piloto</th><th>Boxes</th><th>Pontos</th></tr></thead>
      <tbody>${w.raceResult.slice(0,10).map(r=>`<tr><td>P${r.position}</td><td>${esc(r.name)}</td><td>${r.pitStops||0}</td><td>${r.points}</td></tr>`).join("")}</tbody></table></div></details>`}
    <details class="panel-disclosure"><summary>Calendário <span>${CIRCUITS_2026.length}</span></summary><section class="calendar-grid">
      ${CIRCUITS_2026.map((c,i)=>`<article class="calendar-card ${i===w.round?"is-current":""}" ${i===w.round?'aria-current="step"':""}>
        <b>${i+1}</b><span>${c.flag}</span><div><strong>${esc(c.country)}</strong><small>${esc(c.name)}</small></div>
      </article>`).join("")}</section></details>
    <details class="panel-disclosure"><summary>Sala de troféus <span>${state.trophies.length}</span></summary>
      ${state.trophies.length?`<section class="trophy-grid">${state.trophies.map(t=>`<article class="trophy-card"><span>🏆</span>
        <div><p>${esc(t.grandPrix)} · ${t.season || 2026}</p><h3>${esc(t.winner)}</h3></div></article>`).join("")}</section>`:"<p>Conclua um GP para registrar o pódio.</p>"}</details>`;
}
function currentReport() {
  const weekend = state.technical.weekend;
  const report = weekend.telemetryReport;
  if (report && Object.keys(report).length) {
    return { circuit: weekend.circuit.name, report, reference: F1_TRACKS[weekend.circuit.id] };
  }
  const last = state.technical.lastTelemetry;
  if (last) {
    const circuit = CIRCUITS_2026.find(item => item.name === last.circuit);
    return { ...last, reference: F1_TRACKS[circuit?.id] };
  }
  return { circuit: weekend.circuit.name, report: {}, reference: F1_TRACKS[weekend.circuit.id] };
}

function refreshReportCharts() {
  if (!state || activePage !== "telemetry") return;
  const { report, reference } = currentReport();
  paintReportCharts(content, report, reference);
}
content.addEventListener("toggle", refreshReportCharts, true);
window.addEventListener("resize", refreshReportCharts);

function telemetry() {
  const { circuit, report, reference } = currentReport();
  const sections = reportHtml(report, reference);
  return hero("TELEMETRIA", esc(circuit), "assets/media/gp-telemetria.webp") +
    referenceSummary(reference) + (sections || '<div class="empty">Complete uma sessão com voltas cronometradas para comparar os dois carros aqui.</div>');
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-telemetry-export]");
  if (button) {
    const { report } = currentReport();
    downloadText(telemetryCsv(report, button.dataset.telemetryExport), "text/csv;charset=utf-8", `vale-telemetria-${button.dataset.telemetryExport.toLowerCase()}.csv`);
  }
});
function career(){const labels={leadership:"Liderança",negotiation:"Negociação",politics:"Política",media:"Mídia",technical:"Técnica",people:"Pessoas"};return `${hero("CARREIRA","Reputação, metas e resultados constroem seu mercado — e protegem seu emprego.","assets/media/cinematica-002.webp")}<section class="grid grid--2"><article class="card"><p class="eyebrow">DIRETOR</p><h2>${esc(state.manager.name)}</h2><p>${esc(state.manager.nationality)} · ${state.manager.age} anos na estreia · ${esc(state.manager.originLabel)}</p>${Object.entries(state.manager.attributes).map(([k,v])=>`<div class="budget-row"><span>${labels[k]}</span>${meter(v)}<strong>${Math.round(v)}</strong></div>`).join("")}</article><article class="card"><p class="eyebrow">CONTRATO ATUAL</p><h2>${esc(state.team.name)}</h2><p>Metas ${state.contract.objectiveScore}% · confiança ${state.boardConfidence}% · advertências ${state.contract.warnings}/3</p>${meter(state.contract.objectiveScore,state.contract.objectiveScore<45?"bad":"good")}<p class="person-meta">Revisão formal na semana ${state.contract.reviewWeek}. Falhas persistentes ou confiança abaixo de 18% podem causar demissão.</p></article></section>${state.careerOffers.length?`<div class="section-row"><h2>Propostas recebidas</h2><span class="tag">Janela do mercado</span></div><section class="grid grid--3">${state.careerOffers.map(o=>`<article class="card offer-card"><img src="${officialMedia("team",o.teamName)}" alt="${esc(o.teamName)}"><h3>${esc(o.teamName)}</h3><p>Autonomia ${o.autonomy} · confiança inicial ${o.confidence}</p><small>Válida até a semana ${o.expiresWeek||state.week+4}</small><button class="button button--gold" data-action="accept-offer" data-id="${o.teamKey}">Aceitar proposta</button></article>`).join("")}</section>`:`<div class="empty">Sem propostas neste momento. O mercado costuma se movimentar no início, meio e fim da temporada.</div>`}<div class="section-row"><h2>Histórico</h2></div><div class="table-wrap"><table><thead><tr><th>Semana</th><th>Tipo</th><th>Fato</th></tr></thead><tbody>${state.history.slice().reverse().map(i=>`<tr><td>${i.week}</td><td>${esc(i.type)}</td><td>${esc(i.text)}</td></tr>`).join("")}</tbody></table></div> ${state.seasonHistory.length?`<details class="panel-disclosure"><summary>Histórico <span>${state.careerTotals.seasons} temporadas</span></summary>
      <p>${state.careerTotals.titles} título(s) de construtores na carreira.</p><ul class="career-history">${[...state.seasonHistory].reverse().map(item=>`<li><strong>${item.season} · ${esc(item.teamName || "Carreira")}</strong>
        <span>Equipe P${item.position} · ${item.points ?? "—"} pontos</span>
        <small>Campeões · ${esc(item.driverChampion?.name || "—")} / ${esc(item.constructorChampion?.name || "—")}</small></li>`).join("")}</ul></details>`:""}`}
function archive(){return `${hero("ARQUIVO VISUAL","Todos os 110 PNGs foram renomeados, convertidos para WebP e vinculados por IDs estáveis.","assets/media/capa-logo-horizontal.webp",`<span class="tag tag--good">${assetManifest.length} assets</span>`)}<p class="file-note">data/asset-manifest.json · origem, checksum, dimensões, direitos e QA.</p><section class="gallery">${assetManifest.map(a=>`<figure class="asset-card"><img loading="lazy" src="${a.output_file}" alt="${esc(a.name)}"><figcaption><strong>${esc(a.name)}</strong><small>${esc(a.asset_id)} · ${esc(a.source_file)}</small></figcaption></figure>`).join("")}</section>`}
function roadmap(){const p=[["1","Fundação, carreira e gestão",["Carreira e conselho","Staff e contratos","Finanças e patrocínio","Save, migração e assets"]],["2","Engenharia e fim de semana",["P&D e fabricação","Carro e power unit","Treino e telemetria","Classificação e grid"]],["3","Corrida 2D completa",["Motor determinístico","Estratégia ao vivo","Incidentes e bandeiras","Resultado persistido"]],["4","Integração e versão final",["Calendário diário e propostas","Clima, pneus e boxes realistas","Campeonatos e acessibilidade","Personagens e tutorial Vale"]]];return `${hero("QUATRO PARTES","A carreira completa compartilha um único save migrável.","assets/media/cinematica-060.webp")}<section class="parts">${p.map(([n,t,items])=>`<article class="part-card is-delivered"><span class="part-number">PARTE ${n}</span><h3>${t}</h3><ul>${items.map(x=>`<li>${x}</li>`).join("")}</ul><span class="tag tag--good">Jogável agora</span></article>`).join("")}</section><div class="roadmap-line">Partes 1, 2, 3 e 4 estão integradas no ruleset 2026 e na mesma carreira.</div>`}
function openDialog(html) {
  $("#action-dialog-content").innerHTML = `<div class="modal__body">${html}</div>`;
  actionDialog.showModal();
}
const navDialog = $("#mobile-links");
navDialog.addEventListener("close", () => $(".mobile-menu").setAttribute("aria-expanded", "false"));
function closeDialogs() {
  for (const dialog of [careerDialog, actionDialog, navDialog]) if (dialog.open) dialog.close();
}
function toast(message, bad = false) {
  const region = $("#toast-region");
  const notice = document.createElement("div");
  notice.className = `toast ${bad ? "toast--bad" : ""}`;
  notice.textContent = message;
  region.replaceChildren(notice);
  setTimeout(() => notice.remove(), 3800);
}
function commit(result) {
  const previous = state;
  state = result.state;
  if (result.ok || state !== previous) saveLocal(result.reason);
  renderApp();
  if (!result.ok) toast(result.reason, true);
}
function changePage(page) {
  activePage = page;
  closeDialogs();
  renderApp();
  window.scrollTo(0,0);
  content.focus({ preventScroll: true });
}
function advanceCareerDay() {
  if (state.status !== "employed") return changePage("career");
  const result = advanceDay(state);
  if (!result.ok) return toast(result.reason, true);
  state = result.state;
  const detailedChange = result.seasonComplete || result.launchWeekend || state.technical.weekend.round !== Number(app.dataset.round);
  saveLocal(detailedChange ? result.reason : "");
  app.dataset.round = state.technical.weekend.round;
  if (result.launchWeekend && state.status === "employed") startLiveWeekend();
  else if (result.seasonComplete || state.status !== "employed") changePage(state.status==="employed"?"overview":"career");
  else renderApp();
}
function hire(id){const p=state.staffMarket.find(x=>x.id===id);if(!p)return;openDialog(`<div class="modal__header"><div><p class="eyebrow">MERCADO</p><h2>${esc(p.name)}</h2></div><button class="icon-button" data-action="close-dialog">×</button></div><p>${esc(p.role)} · qualidade ${p.rating} · interesse ${p.interest}</p><form data-form="hire" data-id="${p.id}"><div class="form-grid"><label>Salário anual<input name="salary" type="number" min="300000" step="50000" value="${p.salary}"></label><label>Duração<select name="years"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label></div><p class="person-meta">Bônus 12%. Substituição inclui rescisão e moral.</p><div class="modal__actions"><button type="button" class="button button--dark" data-action="close-dialog">Cancelar</button><button class="button button--gold">Enviar oferta</button></div></form>`)}
function renew(id, sponsor = false) {
  const list = sponsor ? state.sponsorContracts : [...state.team.drivers, ...state.team.staff];
  const person = list.find(item => item.id === id);
  if (!person || person.renewal) return;
  const salary = Math.round(person.salary * 1.25 / 50000) * 50000;
  openDialog(`<header class="modal__header"><div><h2>Renovar ${esc(person.name)}</h2>
    <p>O novo vínculo começa em ${person.contractUntil + 1}.</p></div>
    <button type="button" class="icon-button" data-action="close-dialog" aria-label="Fechar">×</button></header>
    <form data-form="${sponsor?"renew-sponsor":"renew"}" data-id="${esc(id)}"><div class="form-grid">
      ${sponsor?`<label>Valor anual<input name="annualValue" type="number" required min="1000000" step="1" value="${person.annualValue}"></label>
        <label>Ativação<input name="activation" type="number" required min="0" max="100" value="${Math.max(person.activation,80)}"></label>`:
        `<label>Salário anual<input name="salary" type="number" required min="300000" step="50000" value="${salary}"></label>`}
      <label>Temporadas adicionais<select name="years"><option>1</option><option selected>2</option><option>3</option></select></label>
    </div><div class="modal__actions"><button type="submit" class="button button--gold">Enviar renovação</button></div></form>`);
}
function sponsor(id){const s=state.sponsorPipeline.find(x=>x.id===id);if(!s)return;openDialog(`<div class="modal__header"><div><p class="eyebrow">CONTRAPROPOSTA</p><h2>${esc(s.name)}</h2></div><button class="icon-button" data-action="close-dialog">×</button></div><form data-form="sponsor" data-id="${s.id}"><div class="form-grid"><label>Valor anual<input name="annualValue" type="number" min="1000000" step="100000" value="${s.annualValue}"></label><label>Duração<select name="years"><option>1</option><option selected>2</option><option>3</option></select></label><label>Ativação (0–100)<input name="activation" type="number" min="0" max="100" value="65"></label></div><div class="modal__actions"><button type="button" class="button button--dark" data-action="close-dialog">Cancelar</button><button class="button button--gold">Enviar</button></div></form>`)}
function driverHire(id){const p=(state.driverMarket||[]).find(x=>x.id===id);if(!p)return;openDialog(`<div class="modal__header"><div><p class="eyebrow">MERCADO DE PILOTOS</p><h2>${esc(p.name)}</h2></div><button class="icon-button" data-action="close-dialog">×</button></div><form data-form="driver-hire" data-id="${p.id}"><div class="form-grid"><label>Assento<select name="seat"><option value="0">Carro 1 · ${esc(state.team.drivers[0].name)}</option><option value="1">Carro 2 · ${esc(state.team.drivers[1].name)}</option></select></label><label>Salário anual<input name="salary" type="number" min="500000" step="100000" value="${p.salary}"></label><label>Duração<select name="years"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label></div><p class="person-meta">A troca inclui rescisão do titular atual. Revelações não integram o grid oficial 2026 antes da contratação.</p><div class="modal__actions"><button type="button" class="button button--dark" data-action="close-dialog">Cancelar</button><button class="button button--gold">Enviar oferta</button></div></form>`)}
function budget(){openDialog(`<div class="modal__header"><div><p class="eyebrow">FORECAST</p><h2>Orçamento por departamento</h2></div><button class="icon-button" data-action="close-dialog">×</button></div><form data-form="budget">${Object.entries(state.budgets).map(([k,v])=>`<label style="margin:10px 0">${k}<input name="${k}" type="number" min="0" step="250000" value="${v}"></label>`).join("")}<div class="modal__actions"><button type="button" class="button button--dark" data-action="close-dialog">Cancelar</button><button class="button button--gold">Aprovar</button></div></form>`)}
function startLiveWeekend(){if(!state.calendar.raceDue||state.technical.weekend.raceResult||state.status!=="employed"){renderApp();return}const enteredSeason=state.season;for(const property of ["--team-primary","--team-accent","--team-contrast"])liveWeekend.style.setProperty(property,app.style.getPropertyValue(property));liveWeekend.dataset.team=app.dataset.team;app.hidden=true;menu.hidden=true;liveWeekend.hidden=false;window.scrollTo(0,0);liveController?.destroy();liveController=mountLiveWeekend(liveWeekend,state,{onSave(next,msg){state=next;saveLocal(msg)},onExit(next){state=next;liveController=null;if(next.season!==enteredSeason)activePage=next.status==="employed"?"overview":"career";showApp()}})}
function finishIntro(){introVideo.pause();showMenu();menu.querySelector('[data-action="new-career"]').focus()}
async function playIntro() {
  const gate = $("#intro-gate");
  gate.hidden = true;
  try {
    await introVideo.play();
  } catch {
    gate.hidden = false;
    toast("A abertura não pôde ser reproduzida. Use Pular abertura para entrar.", true);
  }
}
introVideo.addEventListener("ended",finishIntro);
document.addEventListener("click",e=>{const p=e.target.closest("[data-page]");if(p){changePage(p.dataset.page);return}const b=e.target.closest("[data-action]");if(!b)return;const{action,id}=b.dataset;if(action==="play-intro")playIntro();if(action==="skip-intro")finishIntro();if(action==="new-career")careerDialog.showModal();if(action==="continue"){const loaded=loadLocal();state=loaded.career;if(state){if(loaded.migrated)saveLocal("");activePage="overview";showApp();if(loaded.recovered)toast("Carreira recuperada da cópia de segurança.")}}if(action==="close-dialog")closeDialogs();if(action==="menu"){closeDialogs();showMenu()}if(action==="save")saveLocal();if(action==="export")exportSave();if(action==="import")$("#import-file").click();if(action==="advance-day")advanceCareerDay();if(action==="toggle-nav"){navDialog.showModal();b.setAttribute("aria-expanded","true")}if(action==="close-nav")navDialog.close();if(action==="hire")hire(id);if(action==="driver-hire")driverHire(id);if(action==="renew")renew(id);if(action==="renew-sponsor")renew(id,true);if(action==="sponsor")sponsor(id);if(action==="develop")commit(startDevelopment(state,id));if(action==="start-weekend")startLiveWeekend();if(action==="next-gp")commit(nextGrandPrix(state));if(action==="budget")budget();if(action==="finish-tutorial"){state.tutorial={active:false,step:1,completed:true};saveLocal("Tutorial concluído.");renderApp()}if(action==="font-scale"){state.preferences.fontScale=Number(id);saveLocal("Escala de texto atualizada.");renderApp()}if(action==="toggle-contrast"){state.preferences.highContrast=!state.preferences.highContrast;saveLocal("Contraste atualizado.");renderApp()}if(action==="toggle-motion"){state.preferences.reducedMotion=!state.preferences.reducedMotion;saveLocal("Animações atualizadas.");renderApp()}if(action==="campaign")openDialog(`<div class="modal__header"><div><p class="eyebrow">MARKETING</p><h2>Campanha de marca</h2></div><button class="icon-button" data-action="close-dialog">×</button></div><form data-form="campaign"><label>Investimento<input name="investment" type="number" min="100000" step="50000" value="500000"></label><p class="person-meta">Retorno depende da equipe comercial; dinheiro não vira desempenho automático.</p><div class="modal__actions"><button type="button" class="button button--dark" data-action="close-dialog">Cancelar</button><button class="button button--gold">Lançar</button></div></form>`);if(action==="accept-offer")commit(acceptCareerOffer(state,id))});
$("#career-form").addEventListener("submit",e=>{e.preventDefault();const form=Object.fromEntries(new FormData(e.currentTarget));if(!form.name.trim()){toast("Informe um nome para o diretor.",true);return}if(loadLocal().career&&!window.confirm("Substituir a carreira deste navegador? Exporte a carreira atual para guardá-la."))return;state=createCareer(form);saveLocal("Carreira criada e salva.");careerDialog.close();activePage="overview";showApp()});
document.addEventListener("input", event => {
  const slider = event.target.closest('[data-form="setup"] input[type="range"]');
  if (slider) slider.nextElementSibling.textContent = slider.value;
});
document.addEventListener("submit",e=>{if(e.target.dataset.form!=="setup")return;e.preventDefault();commit(updateSetup(state,Object.fromEntries(new FormData(e.target))))});
actionDialog.addEventListener("submit",e=>{e.preventDefault();const f=e.target,v=Object.fromEntries(new FormData(f));let r;if(f.dataset.form==="hire")r=signStaff(state,f.dataset.id,v);if(f.dataset.form==="driver-hire")r=signDriver(state,f.dataset.id,v);if(f.dataset.form==="renew")r=renewPerson(state,f.dataset.id,v);if(f.dataset.form==="renew-sponsor")r=renewSponsor(state,f.dataset.id,v);if(f.dataset.form==="sponsor")r=signSponsor(state,f.dataset.id,v);if(f.dataset.form==="budget")r=updateBudgets(state,v);if(f.dataset.form==="campaign")r=launchCampaign(state,v.investment);actionDialog.close();if(r)commit(r)});
function downloadText(text, type, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function exportSave() {
  if (!state) return;
  const manager = state.manager.name.replace(/\W+/g, "-").toLowerCase();
  downloadText(JSON.stringify(state, null, 2), "application/json", `f1-vale-${manager}-dia-${state.calendar.day}.json`);
  toast("Save exportado.");
}
$("#import-file").addEventListener("change", async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = "";
  if (!file) return;
  try {
    if (file.size > MAX_SAVE_BYTES) throw new Error("O save deve ter até 4 MiB.");
    const career = parseCareer(await file.text());
    if (loadLocal().career && !window.confirm("Substituir a carreira deste navegador pelo save importado?")) return;
    const previous = state;
    state = career;
    if (!saveLocal("Save importado.")) {
      state = previous;
      return;
    }
    activePage = "overview";
    showApp();
  } catch (error) {
    toast(error instanceof SyntaxError ? "O arquivo não contém um save JSON válido." : error.message, true);
  }
});
async function loadAssets(){try{const r=await fetch("data/asset-manifest.json"),d=await r.json();assetManifest=d.assets||[]}catch(e){console.warn(e)}}
function registerWebMCP(){const c=document.modelContext;if(!c?.registerTool)return;const reg=t=>{try{Promise.resolve(c.registerTool(t)).catch(console.error)}catch(e){console.error(e)}};reg({name:"read_career_summary",title:"Ler carreira",description:"Retorna o resumo da carreira ativa sem alterar estado.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute(){if(!state)throw new Error("Nenhuma carreira ativa");return{manager:state.manager.name,team:state.team.name,day:state.calendar.day,week:state.week,cash:state.cash,boardConfidence:state.boardConfidence}}});reg({name:"advance_career_day",title:"Avançar dia",description:"Avança o calendário da carreira em um dia e para quando chega o fim de semana de corrida.",inputSchema:{type:"object",properties:{confirm:{type:"boolean"}},required:["confirm"],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){if(input?.confirm!==true)throw new Error("Confirmação obrigatória");if(!state)throw new Error("Nenhuma carreira ativa");const r=advanceDay(state);state=r.state;saveLocal(r.reason);renderApp();return{ok:r.ok,day:state.calendar.day,raceDue:state.calendar.raceDue,cash:state.cash,boardConfidence:state.boardConfidence}}});reg({name:"save_career",title:"Salvar carreira",description:"Persiste a carreira ativa neste dispositivo.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(){if(!state)throw new Error("Nenhuma carreira ativa");const ok=saveLocal();return{ok,saveId:state.saveId,updatedAt:state.updatedAt}}})}
refreshMenu();registerWebMCP();void loadAssets();
