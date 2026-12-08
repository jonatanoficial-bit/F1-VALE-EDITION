import { emptyChampionship, exchangeTeams, hydratePaddock, regulationChanges, rollPaddock, teamKey } from "./paddock.mjs";
import {
  contractStartSeason, LAST_PAYMENT_WEEK, markPreparation, negotiateExtension,
  normalizeContract, prepareObjective, rollContract, seasonFunding, settlePreparation,
  sponsorClosingBalance, startingContract,
} from "./career-cycle.mjs";
import { CIRCUITS_2026, DEVELOPMENT_AREAS, DRIVERS_2026, GAME_VERSION, ORIGINS, REVELATION_DRIVERS, RULESET, SCHEMA_VERSION, SPONSORS, STAFF_MARKET, SUPPORT_CHARACTERS, TEAMS, WEEKLY_EVENTS } from "./data/game-data.mjs";

export const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));
export const deepCopy = value => JSON.parse(JSON.stringify(value));
export const money = value => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
export const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

function hashSeed(value) {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function seededRandom(seed) {
  let value = hashSeed(seed);
  value += 0x6D2B79F5;
  let t = value;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createCareer(config) {
  const team = deepCopy(TEAMS[config.teamId] || TEAMS.mercedes);
  const origin = ORIGINS[config.origin] || ORIGINS.estrategista;
  team.drivers[1].years = 1;
  for (const person of [...team.drivers, ...team.staff]) normalizeContract(person, RULESET.season);
  const career = {
    schemaVersion: SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    ruleset: deepCopy(RULESET),
    saveId: `career-${Date.now()}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: "employed",
    week: 1,
    calendar: { day: 1, nextRaceDay: 5, raceDue: false, label: "Segunda-feira" },
    season: RULESET.season,
    manager: {
      name: config.name.trim(), nationality: config.nationality || "Brasil", age: Number(config.age) || 38,
      pronouns: config.pronouns || "ele/dele", language: "pt-BR", origin: config.origin,
      originLabel: origin.label, style: config.style || "equilibrado", reputation: 50,
      attributes: { leadership: origin.leadership, negotiation: origin.negotiation, politics: origin.politics, media: origin.media, technical: origin.technical, people: origin.people },
    },
    team,
    cash: team.cash,
    costCap: { limit: RULESET.costCap, spent: 5_800_000, committed: 13_500_000 },
    budgets: { Técnica: 31_000_000, Corrida: 16_000_000, Operações: 22_000_000, Comercial: 7_000_000, Pessoas: 5_000_000 },
    sponsorContracts: [],
    staffMarket: deepCopy(STAFF_MARKET),
    sponsorPipeline: deepCopy(SPONSORS),
    driverMarket: [
      ...DRIVERS_2026.filter(driver => driver.seasonStatus === "reserve-market").map(driver => ({ ...driver, rating: driver.overall, potential: driver.overall + 1, salary: 4_800_000, interest: 68, official: true, assetId: `official-driver-portrait-${driver.id}` })),
      ...REVELATION_DRIVERS.map(driver => ({ ...driver, rating: Math.max(62, driver.potential - 18), salary: 850_000, interest: 84, official: false, assetId: null })),
    ],
    inbox: [
      { id: "welcome-vale", week: 1, day: 1, senderId: "vale", sector: "Tutorial", title: "Bem-vindo ao paddock", text: `Eu sou Vale. Vou acompanhar sua carreira em ${team.name}. Avance os dias, leia os setores e prepare os dois carros antes de cada GP.`, read: false },
      { id: "welcome-board", week: 1, day: 1, senderId: "camila", sector: "Conselho", title: "Metas do contrato", text: `O conselho exige evolução sustentável, caixa positivo e resultados compatíveis com o nível ${team.overall} da equipe. Confiança abaixo de 18% pode encerrar seu contrato.`, read: false },
    ],
    history: [{ week: 1, type: "career", text: `${config.name.trim()} assumiu ${team.name}.` }],
    financialLog: [{ week: 1, category: "Saldo inicial", amount: team.cash, includedInCap: false }],
    boardConfidence: team.boardConfidence,
    morale: Math.round(average(team.staff.map(item => item.morale))),
    brand: team.brand,
    departmentProgress: { Técnica: 0, Corrida: 0, Operações: 0, Comercial: 0, Pessoas: 0 },
    technical: createTechnicalState(team),
    lastEvent: null,
    careerOffers: [],
    trophies: [],
    championship: null,
    careerTotals: { seasons: 0, titles: 0 },
    seasonWork: { campaignSpend: 0 },
    seasonHistory: [],
    preferences: { fontScale: 100, highContrast: false, reducedMotion: false },
    tutorial: { active: true, step: 0, completed: false },
    contract: { warnings: 0, objectiveScore: 66, reviewWeek: 13 },
    simulation: { completedRaces: 0, completedSprints: 0, safetyCars: 0, virtualSafetyCars: 0, redFlags: 0, retirements: 0, penalties: 0 },
    seasonSummary: null,
  };
  hydratePaddock(career);
  career.championship = emptyChampionship(career);
  career.seasonPlan = makeSeasonPlan(career);
  prepareObjective(career);
  return career;
}

export function createTechnicalState(team) {
  const seed = team.overall || 70;
  return {
    car: { aero: clamp(seed - 3), chassis: clamp(seed - 1), power: clamp(seed), reliability: clamp(seed + 2) },
    researchPoints: 8,
    factoryCapacity: 2,
    projects: [],
    completedProjects: [],
    setup: { frontWing: 50, rearWing: 50, suspension: 50, brakeBalance: 55 },
    weekend: { round: 0, phase: "factory", circuit: CIRCUITS_2026[0], practiceRuns: [], telemetry: null, qualifying: null, sprintResult: null, raceResult: null },
  };
}

export function startDevelopment(state, areaId) {
  const next = deepCopy(state), area = DEVELOPMENT_AREAS.find(item => item.id === areaId);
  if (!area) return { ok: false, reason: "Área de desenvolvimento inválida.", state };
  const researchCost = 4;
  if (next.technical.researchPoints < researchCost) return { ok: false, reason: "Pesquisa insuficiente para iniciar o projeto.", state };
  if (next.technical.car[area.stat] >= 100) return { ok: false, reason: "Esta área já atingiu o limite de desempenho.", state };
  if (next.technical.projects.length >= next.technical.factoryCapacity) return { ok: false, reason: "A fábrica já está operando em capacidade máxima.", state };
  if (next.costCap.spent + next.costCap.committed + area.baseCost > next.costCap.limit) {
    return { ok: false, reason: "O projeto ultrapassaria o orçamento disponível no teto de custos.", state };
  }
  if (next.cash < area.baseCost) return { ok: false, reason: "Caixa insuficiente para iniciar o projeto.", state };
  if (next.technical.projects.some(project => project.areaId === areaId)) return { ok: false, reason: "Já existe um projeto ativo nessa área.", state };
  next.cash -= area.baseCost;
  next.technical.researchPoints -= researchCost;
  next.costCap.spent += area.baseCost;
  next.technical.projects.push({ id: `${areaId}-${next.week}`, areaId, label: area.label, stat: area.stat, cost: area.baseCost, weeksRemaining: area.duration, totalWeeks: area.duration, expectedGain: 2 + Math.floor(seededRandom(`${next.saveId}:${next.season}:${areaId}:${next.week}`) * 4) });
  next.financialLog.push({ week: next.week, category: `P&D: ${area.label}`, amount: -area.baseCost, includedInCap: true });
  next.history.push({ week: next.week, type: "engineering", text: `Projeto de ${area.label} iniciado.` });
  return { ok: true, reason: `${area.label}: desenvolvimento iniciado.`, state: finalize(next) };
}

export function updateSetup(state, setup) {
  const next = deepCopy(state);
  const settings = Object.keys(next.technical.setup).map(key => [key, Number(setup[key])]);
  if (settings.some(([, value]) => !Number.isFinite(value))) {
    return { ok: false, reason: "Valores de acerto inválidos.", state };
  }
  next.technical.setup = Object.fromEntries(settings.map(([key, value]) => [key, clamp(value)]));
  markPreparation(next, "setup");
  next.history.push({ week: next.week, type: "setup", text: "Acerto dos dois carros atualizado para o próximo treino." });
  return { ok: true, reason: "Acerto salvo.", state: finalize(next) };
}

export function setupScore(technical, circuit) {
  const targetWing = circuit.aero > 75 ? 70 : circuit.power > 75 ? 38 : 54;
  const targetSuspension = circuit.tyre > 70 ? 62 : 48;
  return clamp(100 - Math.abs(technical.setup.frontWing - targetWing) * .7 - Math.abs(technical.setup.rearWing - targetWing) * .55 - Math.abs(technical.setup.suspension - targetSuspension) * .55 - Math.abs(technical.setup.brakeBalance - 55) * .4);
}

export function runPractice(state) {
  const next = deepCopy(state), weekend = next.technical.weekend;
  if (weekend.practiceRuns.length >= 3) return { ok: false, reason: "As três sessões de treino já foram concluídas.", state };
  const session = weekend.practiceRuns.length + 1, setup = setupScore(next.technical, weekend.circuit);
  const car = average(Object.values(next.technical.car));
  const feedback = average(next.team.drivers.map(driver => driver.feedback || driver.rating));
  const pace = clamp(car * .56 + setup * .28 + feedback * .16 + (seededRandom(`${next.saveId}:fp:${weekend.round}:${session}`) - .5) * 5);
  const tyreWear = clamp(100 - weekend.circuit.tyre * .55 - next.technical.car.reliability * .18 + (100 - setup) * .2, 8, 82);
  weekend.practiceRuns.push({ session: `TL${session}`, pace: Math.round(pace), setup: Math.round(setup), tyreWear: Math.round(tyreWear) });
  weekend.telemetry = { pace: Math.round(pace), setup: Math.round(setup), tyreWear: Math.round(tyreWear), confidence: clamp(Math.round(feedback * .7 + session * 7)) };
  weekend.phase = session === 3 ? "qualifying-ready" : "practice";
  next.history.push({ week: next.week, type: "practice", text: `TL${session} concluído em ${weekend.circuit.name}: ritmo ${Math.round(pace)}.` });
  return { ok: true, reason: `TL${session} concluído. Telemetria atualizada.`, state: finalize(next) };
}

export function runQualifying(state) {
  const next = deepCopy(state), weekend = next.technical.weekend;
  if (weekend.practiceRuns.length < 1) return { ok: false, reason: "Complete pelo menos um treino antes da classificação.", state };
  if (weekend.qualifying) return { ok: false, reason: "A classificação deste GP já foi concluída.", state };
  const setup = setupScore(next.technical, weekend.circuit), car = average(Object.values(next.technical.car));
  const results = next.team.drivers.map((driver, index) => {
    const performance = driver.pace * .48 + car * .34 + setup * .18 + (seededRandom(`${next.saveId}:q:${weekend.round}:${driver.id}`) - .5) * 8;
    return { driverId: driver.id, name: driver.name, performance: Math.round(performance * 10) / 10, position: clamp(Math.round(23 - performance / 4.8 + index), 1, 22) };
  }).sort((a, b) => a.position - b.position);
  weekend.qualifying = results;
  weekend.phase = "grid-set";
  next.history.push({ week: next.week, type: "qualifying", text: `Grid definido em ${weekend.circuit.name}: ${results.map(item => `${item.name} P${item.position}`).join(" e ")}.` });
  return { ok: true, reason: "Classificação concluída e grid salvo.", state: finalize(next) };
}

export function raceTarget(state) {
  return Math.max(3, Math.round(12 - (state.team.overall - 60) / 4));
}

export function rankStandings(entries) {
  return Object.values(entries).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    for (let index = 1; index < 22; index++) {
      const difference = (b.finishes?.[index] || 0) - (a.finishes?.[index] || 0);
      if (difference) return difference;
    }
    return 0;
  });
}

function saveTelemetryReport(state) {
  const { telemetryReport, circuit } = state.technical.weekend;
  if (telemetryReport && Object.keys(telemetryReport).length) {
    state.technical.lastTelemetry = { circuit: circuit.name, report: telemetryReport, season: state.season };
  }
}

function settleSponsorYear(state) {
  const balance = sponsorClosingBalance(state);
  if (!balance) return;
  state.cash += balance;
  for (const partner of state.sponsorContracts) {
    if ((partner.effectiveSeason ?? state.season) <= state.season) partner.paymentsReceived = partner.annualValue;
  }
  state.financialLog.push({ week: state.week, season: state.season,
    category: "Acerto de patrocínios", amount: balance, includedInCap: false });
}

export function nextGrandPrix(state) {
  if (state.seasonSummary?.completed) return startNextSeason(state);
  if (!state.technical.weekend.raceResult) return { ok: false, reason: "Conclua a corrida desta etapa primeiro.", state };
  if (state.technical.weekend.round === CIRCUITS_2026.length - 1) return startNextSeason(state);

  const next = deepCopy(state);
  saveTelemetryReport(next);
  next.technical.weekend = makeWeekend(next.technical.weekend.round + 1);
  next.calendar.nextRaceDay = Math.max(next.calendar.day + 5, next.calendar.nextRaceDay + 7);
  next.calendar.raceDue = false;
  prepareObjective(next);
  return { ok: true, reason: `Preparação para ${next.technical.weekend.circuit.grandPrix} iniciada.`, state: finalize(next) };
}

function makeWeekend(round) {
  return { round, phase: "factory", circuit: CIRCUITS_2026[round], practiceRuns: [],
    telemetry: null, qualifying: null, sprintResult: null, raceResult: null };
}

function makeSeasonPlan(state, previousPosition = null) {
  const own = state.team.overall;
  const expected = 1 + Object.values(state.paddock.rivals).filter(team => team.overall > own).length;
  const position = previousPosition === null ? expected : Math.round(expected * .55 + previousPosition * .45 - .5);
  return { position: clamp(position, 1, 11), previousPosition };
}

function pruneCareer(state) {
  // Keep full recent standings and compact older seasons to retain a bounded local save.
  state.seasonHistory = state.seasonHistory.slice(-60);
  for (const season of state.seasonHistory.slice(0, -5)) delete season.championship;
  state.history = state.history.slice(-200);
  state.financialLog = state.financialLog.slice(-240);
  state.inbox = state.inbox.slice(0, 130);
  state.trophies = state.trophies.slice(0, 140);
  state.technical.completedProjects = state.technical.completedProjects.slice(0, 120);
}

export function startNextSeason(state) {
  const { weekend } = state.technical;
  if (!state.seasonSummary?.completed && !(weekend.round === CIRCUITS_2026.length - 1 && weekend.raceResult)) {
    return { ok: false, reason: "Conclua o último GP para avançar o ano.", state };
  }
  if (state.seasonHistory.some(item => item.season === state.season)) {
    return { ok: false, reason: "A temporada já foi registrada.", state };
  }
  const next = deepCopy(state);
  const previousYear = next.season;
  const year = previousYear + 1;
  const own = teamKey(next.team);
  const drivers = rankStandings(next.championship.drivers);
  const constructors = rankStandings(next.championship.constructors);
  const position = next.seasonSummary?.position || constructors.findIndex(item => item.teamId === own) + 1 || 11;
  const summary = {
    season: previousYear, completed: true, driverChampion: drivers[0], constructorChampion: constructors[0],
    position, points: next.championship.constructors[own]?.points ?? 0, teamName: next.seasonSummary?.teamName ?? next.team.name,
    teamId: own, completedAt: next.seasonSummary?.completedAt ?? new Date().toISOString(),
  };

  saveTelemetryReport(next);
  settleSponsorYear(next);
  next.seasonHistory.push({ ...summary, championship: next.championship });
  next.careerTotals.seasons++;
  if (summary.constructorChampion?.teamId === own) next.careerTotals.titles++;
  for (const key of ["history", "financialLog", "inbox", "trophies"]) {
    for (const item of next[key]) item.season ??= previousYear;
  }

  const funding = seasonFunding(position);
  const offWeeks = Math.max(0, 52 - next.week);
  const operating = Object.values(next.budgets).reduce((sum, value) => sum + value, 0);
  const winterCosts = Math.round((payroll(next) + operating * .12) * offWeeks / 52);
  const mandate = next.seasonPlan.position;
  const targetMet = position <= mandate;
  const retention = next.boardConfidence + (targetMet ? 7 : -Math.min(16, 4 + (position - mandate) * 2));
  const dismissed = next.status !== "employed" || retention < 23 || next.cash + funding - winterCosts < -8_000_000;
  const newRules = regulationChanges(year);
  const researchGrant = 5 + position;
  const { departures, arrivals, retired, moves } = rollPaddock(next, year, constructors.map(item => item.teamId), newRules, seededRandom);

  const previousPartners = next.sponsorContracts;
  next.sponsorContracts = previousPartners.flatMap(partner => {
    const retained = rollContract(partner, year);
    if (!retained) return [];
    if (partner.effectiveSeason === year) return [retained];
    // Prize position and real marketing expenditure affect the next negotiation.
    const activationScore = Math.min(12, next.seasonWork.campaignSpend / 200_000);
    const relationship = clamp((partner.relationship ?? 60) +
      (targetMet ? 5 : -6) + activationScore - partner.activation * .075);
    return [{ ...retained, effectiveSeason: year, signedWeek: 0, paymentsReceived: 0, relationship }];
  });
  next.sponsorPipeline = deepCopy(SPONSORS.filter(item => !next.sponsorContracts.some(partner => partner.id === item.id)));
  departures.push(...previousPartners.filter(item => !next.sponsorContracts.some(partner => partner.id === item.id))
    .map(item => item.name));

  if (newRules) {
    const stock = createTechnicalState(next.team).car;
    for (const key of Object.keys(stock)) {
      next.technical.car[key] = Math.round(stock[key] + (next.technical.car[key] - stock[key]) * .58);
    }
    for (const project of next.technical.projects) project.expectedGain = Math.max(1, Math.round(project.expectedGain * .68));
  }
  next.technical.researchPoints = Math.min(140, next.technical.researchPoints + researchGrant);
  next.cash += funding - winterCosts;
  next.season = year;
  next.week = 1;
  next.calendar = { day: 1, nextRaceDay: 5, raceDue: false, label: "Segunda-feira" };
  next.technical.weekend = makeWeekend(0);
  next.championship = emptyChampionship(next);
  next.seasonSummary = null;
  next.costCap = { limit: RULESET.costCap, spent: 0, committed: 0 };
  next.ruleset = { ...next.ruleset, season: year };
  next.careerOffers = [];
  next.lastEvent = null;
  next.brand = clamp(next.brand + (targetMet ? 2 : -2));
  next.boardConfidence = clamp(retention, 12);
  const warnings = targetMet ? Math.max(0, next.contract.warnings - 1)
    : Math.min(2, next.contract.warnings + Number(position - mandate >= 3));
  next.contract = { warnings, objectiveScore: next.boardConfidence, reviewWeek: 13 };
  next.seasonPlan = makeSeasonPlan(next, position);
  next.seasonWork = { campaignSpend: 0 };
  next.seasonBrief = {
    year, previousYear, position, targetMet, funding, winterCosts, researchGrant,
    newRules, retired, moves, departures, arrivals, dismissed,
  };
  next.financialLog.push({ week: 1, season: year, category: `Custos da entressafra ${previousYear}`, amount: -winterCosts, includedInCap: false });
  next.financialLog.push({ week: 1, season: year, category: `Distribuição e orçamento ${year}`, amount: funding, includedInCap: false });
  next.inbox.unshift({ id: `season-${year}`, week: 1, day: 1, season: year, senderId: "vale", sector: "Carreira",
    title: `Temporada ${year} aberta`, text: `P${position} em ${previousYear}. Meta em ${year}: P${next.seasonPlan.position}.`, read: false });
  if (dismissed) dismissManager(next);
  else if (next.manager.reputation >= 52) generateCareerOffers(next);
  prepareObjective(next);
  pruneCareer(next);
  return { ok: true, reason: `Temporada ${year} preparada automaticamente.`, state: finalize(next), seasonComplete: true };
}

const RACE_POINTS=[25,18,15,12,10,8,6,4,2,1],SPRINT_POINTS=[8,7,6,5,4,3,2,1];
function ensureChampionship(next){
  next.championship ||= emptyChampionship(next);
  next.championship.drivers||={};next.championship.constructors||={};next.championship.rounds||=[];
  for(const [key,team] of Object.entries(TEAMS))next.championship.constructors[key]||={teamId:key,name:team.name,points:0,wins:0,sprintWins:0};
}
function scoreResults(next,results,points,sprint=false){
  ensureChampionship(next);
  results.forEach((row, index) => {
    const tally = row.status === "DNF" ? 0 : points[index] || 0;
    const driver = next.championship.drivers[row.driverId] ||= {
      driverId: row.driverId, name: row.name, teamId: row.teamId, points: 0, wins: 0, sprintWins: 0,
    };
    const team = next.championship.constructors[row.teamId];
    if (!team) return;
    row.points = tally;
    for (const entry of [driver, team]) {
      entry.points += tally;
      if (row.status === "DNF") continue;
      if (sprint) {
        if (index === 0) entry.sprintWins = (entry.sprintWins || 0) + 1;
      } else {
        entry.finishes ||= Array(22).fill(0);
        entry.finishes[index] = (entry.finishes[index] || 0) + 1;
        if (index === 0) entry.wins++;
      }
    }
  });
}
function matchingWeekend(state, meta) {
  return state.calendar.raceDue && (meta.season === undefined || meta.season === state.season) &&
    (meta.circuitId === undefined || meta.circuitId === state.technical.weekend.circuit.id);
}

export function recordSprintResult(state,rawResults,meta={}){
  if (!matchingWeekend(state, meta)) return { ok: false, reason: "Resultado de outra etapa.", state };
  const next=deepCopy(state),weekend=next.technical.weekend;if(!weekend.circuit.sprint||weekend.sprintResult||weekend.raceResult)return{ok:false,reason:"A Sprint desta etapa já foi registrada.",state};
  const results=deepCopy(rawResults);scoreResults(next,results,SPRINT_POINTS,true);weekend.sprintResult=results;next.simulation||={};next.simulation.completedSprints=(next.simulation.completedSprints||0)+1;
  next.history.push({week:next.week,type:"sprint",text:`${results[0]?.name||"—"} venceu a Sprint de ${weekend.circuit.grandPrix}.`});
  next.inbox.unshift({id:`sprint-${next.season}-${weekend.round}`,week:next.week,day:next.calendar?.day,senderId:"camila",sector:"Direção esportiva",title:"Resultado da Sprint",text:`${results[0]?.name||"—"} venceu. ${results.filter(r=>next.team.drivers.some(d=>d.id===r.driverId)).map(r=>`${r.name} P${r.position}`).join(" e ")}.`,read:false});
  return{ok:true,reason:"Resultado da Sprint registrado.",state:finalize(next)};
}
export function recordRaceResult(state,rawResults,meta={}){
  if (!matchingWeekend(state, meta)) return { ok: false, reason: "Resultado de outra etapa.", state };
  const next=deepCopy(state),weekend=next.technical.weekend;if(weekend.raceResult||next.championship.rounds.some(round=>round.circuitId===weekend.circuit.id||round.round===weekend.round+1))return{ok:false,reason:"A corrida desta etapa já foi registrada.",state};
  const results=deepCopy(rawResults),winner=rawResults.find(row=>row.status!=="DNF");scoreResults(next,results,RACE_POINTS,false);weekend.raceResult=results;weekend.phase="completed";next.calendar.raceDue=false;next.simulation||={};next.simulation.completedRaces=(next.simulation.completedRaces||0)+1;
  for(const key of ["safetyCars","virtualSafetyCars","redFlags","retirements","penalties"])next.simulation[key]=(next.simulation[key]||0)+(Number(meta[key])||0);
  next.championship.rounds.push({round:weekend.round+1,season:next.season,circuitId:weekend.circuit.id,grandPrix:weekend.circuit.grandPrix,winner:winner?.name||"—",sprintWinner:weekend.sprintResult?.[0]?.name||null});
  if (winner) next.trophies.unshift({id:`trophy-${weekend.circuit.id}-${Date.now()}`,round:weekend.round+1,season:next.season,circuitId:weekend.circuit.id,grandPrix:weekend.circuit.grandPrix,country:weekend.circuit.country,flag:weekend.circuit.flag,winner:winner.name,podium:results.filter(row=>row.status!=="DNF").slice(0,3).map(r=>({name:r.name,team:r.teamName||TEAMS[r.teamId]?.name||r.teamId,flag:r.flag||"🏁"}))});
  const teamResult=results.filter(r=>r.teamId===next.team.id.replace("team-2026-","")),target=raceTarget(next),met=teamResult.some(r=>r.position<=target&&r.status!=="DNF");next.boardConfidence=clamp(next.boardConfidence+(met?3:-5));next.manager.reputation=clamp(next.manager.reputation+(met?2:-1));
  next.inbox.unshift({id:`race-report-${next.season}-${weekend.circuit.id}`,week:next.week,day:next.calendar?.day,senderId:"camila",sector:"Direção esportiva",title:`Relatório: ${weekend.circuit.grandPrix}`,text:`Meta P${target}: ${met?"cumprida":"não cumprida"}. ${teamResult.map(r=>`${r.name} ${r.status==="DNF"?"DNF":`P${r.position}`}`).join(" e ")}. Conselho: ${next.boardConfidence}%.`,read:false});
  next.history.push({week:next.week,type:"race",text:`${winner ? `${winner.name} venceu` : "Sem classificados em"} ${weekend.circuit.grandPrix}; ${next.team.name}: ${teamResult.map(r=>r.status==="DNF"?`${r.name} DNF`:`${r.name} P${r.position}`).join(" e ")}.`});
  if (weekend.round === CIRCUITS_2026.length - 1) return startNextSeason(next);
  return{ok:true,reason:winner ? `Corrida concluída: ${winner.name} venceu.` : "Corrida concluída sem classificados.",state:finalize(next)};
}

export function payroll(state) {
  return [...state.team.staff, ...state.team.drivers].reduce((sum, person) => sum + person.salary, 0);
}

export function staffAverage(state) {
  return Math.round(average(state.team.staff.map(person => person.rating)));
}

export function sponsorAnnual(state) {
  return state.sponsorContracts.reduce((sum, contract) => sum + contract.annualValue, 0);
}

function sponsorInstallment(contract, week, season) {
  if ((contract.effectiveSeason ?? season) > season || week <= contract.signedWeek) return 0;
  const remaining = Math.max(0, contract.annualValue - contract.paymentsReceived);
  return Math.round(remaining / Math.max(1, LAST_PAYMENT_WEEK - week + 1));
}

export function nextSponsorIncome(state) {
  return state.sponsorContracts.reduce((sum, contract) => sum + sponsorInstallment(contract, state.week + 1, state.season), 0);
}

export function budgetUsedPercent(state) {
  return clamp(((state.costCap.spent + state.costCap.committed) / state.costCap.limit) * 100, 0, 999);
}

export function signStaff(state, candidateId, offer) {
  const next = deepCopy(state);
  const candidate = next.staffMarket.find(item => item.id === candidateId);
  if (!candidate) return { ok: false, reason: "Candidato indisponível.", state };
  const salary = Number(offer.salary);
  const years = Number(offer.years);
  const signingBonus = Math.round(salary * 0.12);
  if (!Number.isSafeInteger(salary) || salary <= 0 || !Number.isInteger(years) || years < 1 || years > 4) return { ok: false, reason: "Oferta inválida.", state };
  const replaced = next.team.staff.find(item => item.role === candidate.role);
  const severance = replaced && replaced.contractUntil >= contractStartSeason(next)
    ? Math.round(replaced.salary * Math.max(.2, replaced.years * .35)) : 0;
  if (next.cash < signingBonus + severance) return { ok: false, reason: "Caixa insuficiente para o bônus e a rescisão.", state };
  const salaryScore = clamp((salary / candidate.salary) * 55, 0, 80);
  const projectScore = next.team.reputation * 0.18 + next.manager.attributes.negotiation * 0.16;
  const termScore = years * 4;
  const threshold = 64 + seededRandom(`${next.saveId}:${candidateId}:${next.week}`) * 28;
  const score = salaryScore + projectScore + termScore + candidate.interest * 0.08;
  next.history.push({ week: next.week, type: "negotiation", text: `Oferta enviada a ${candidate.name}: ${money(salary)}/ano por ${years} temporada(s).` });
  if (score < threshold) {
    next.manager.attributes.negotiation = clamp(next.manager.attributes.negotiation + 0.2);
    return { ok: false, reason: `${candidate.name} recusou: pacote abaixo das expectativas do mercado.`, state: finalize(next) };
  }
  if (replaced) {
    next.cash -= severance;
    next.financialLog.push({ week: next.week, category: `Rescisão: ${replaced.name}`, amount: -severance, includedInCap: false });
    next.team.staff = next.team.staff.filter(item => item.id !== replaced.id);
    next.morale = clamp(next.morale - 2);
  }
  next.cash -= signingBonus;
  next.team.staff.push({ ...candidate, salary, ...startingContract(next, years), morale: 67, fatigue: 8 });
  next.staffMarket = next.staffMarket.filter(item => item.id !== candidateId);
  next.financialLog.push({ week: next.week, category: `Bônus: ${candidate.name}`, amount: -signingBonus, includedInCap: false });
  next.history.push({ week: next.week, type: "staff", text: `${candidate.name} assinou como ${candidate.role}.` });
  next.boardConfidence = clamp(next.boardConfidence + (candidate.rating >= 78 ? 2 : 1));
  return { ok: true, reason: `${candidate.name} aceitou o contrato.`, state: finalize(next) };
}

export function signDriver(state, candidateId, offer) {
  const next = deepCopy(state);
  const candidate = next.driverMarket.find(item => item.id === candidateId);
  const seat = Number(offer.seat);
  const salary = Number(offer.salary);
  const years = Number(offer.years);
  const rivalHasContract = Object.values(next.paddock.rivals).some(team=>team.drivers.some(driver=>driver.id===candidateId));
  if (!candidate || rivalHasContract || ![0, 1].includes(seat) || !Number.isFinite(salary) || salary <= 0 || !Number.isInteger(years) || years < 1 || years > 4) return { ok: false, reason: "Oferta de piloto inválida.", state };
  const current = next.team.drivers[seat];
  const buyout = current.contractUntil >= contractStartSeason(next) ? Math.round(current.salary * .45) : 0;
  const signingBonus = Math.round(salary * 0.15);
  if (next.cash < buyout + signingBonus) return { ok: false, reason: "Caixa insuficiente para rescisão e assinatura.", state };
  const score = salary / candidate.salary * 48 + years * 6 + next.team.reputation * 0.17 + next.manager.attributes.negotiation * 0.18 + candidate.interest * 0.1;
  const threshold = 88 + seededRandom(`${candidateId}:${next.week}:${salary}`) * 22;
  next.history.push({ week: next.week, type: "driver-market", text: `Oferta enviada a ${candidate.name} para o Carro ${seat + 1}.` });
  if (score < threshold) return { ok: false, reason: `${candidate.name} recusou o projeto.`, state: finalize(next) };
  next.cash -= buyout + signingBonus;
  next.financialLog.push({ week: next.week, category: `Troca de piloto: ${candidate.name}`, amount: -(buyout + signingBonus), includedInCap: false });
  next.driverMarket.push({ ...current, interest: 62, official: DRIVERS_2026.some(driver => driver.id === current.id) });
  next.team.drivers[seat] = { ...candidate, role: `Piloto ${seat + 1}`, salary, ...startingContract(next, years), morale: 68, pace: candidate.rating, feedback: Math.max(60, candidate.rating - 4), consistency: Math.max(60, candidate.rating - 3), marketing: 72 };
  next.driverMarket = next.driverMarket.filter(item => item.id !== candidateId);
  next.boardConfidence = clamp(next.boardConfidence + (candidate.rating >= current.rating ? 2 : -1));
  next.history.push({ week: next.week, type: "driver-market", text: `${candidate.name} assumiu o Carro ${seat + 1}; ${current.name} entrou no mercado.` });
  return { ok: true, reason: `${candidate.name} assinou com a equipe.`, state: finalize(next) };
}

export function renewPerson(state, personId, offer) {
  const next = deepCopy(state);
  const person = [...next.team.staff, ...next.team.drivers].find(item => item.id === personId);
  const salary = Number(offer.salary);
  const years = Number(offer.years);
  if (!person || person.renewal) return { ok: false, reason: "Contrato indisponível para renovar.", state };
  if (!Number.isSafeInteger(salary) || salary < 300_000 || !Number.isInteger(years) || years < 1 || years > 3) {
    return { ok: false, reason: "Informe salário e duração válidos.", state };
  }
  const expectation = person.salary * (1 + Math.max(0, person.rating - 70) / 120);
  const score = salary / expectation * 65 + years * 6 + next.manager.attributes.negotiation * .18 + person.morale * .08;
  const threshold = 83 + seededRandom(`${personId}:${next.season}:${next.week}:${salary}`) * 18;
  if (score < threshold) {
    person.morale = clamp(person.morale - 3);
    next.history.push({ week: next.week, type: "contract", text: `${person.name} recusou a renovação.` });
    return { ok: false, reason: "A proposta foi recusada.", state: finalize(next) };
  }
  person.renewal = negotiateExtension(next, person, years, { salary });
  person.morale = clamp(person.morale + 4);
  markPreparation(next, "contracts");
  next.history.push({ week: next.week, type: "contract", text: `${person.name} renovou até ${person.renewal.until}.` });
  return { ok: true, reason: `Renovação de ${person.name} assinada.`, state: finalize(next) };
}

export function renewSponsor(state, sponsorId, offer) {
  const next = deepCopy(state);
  const partner = next.sponsorContracts.find(item => item.id === sponsorId);
  const annualValue = Number(offer.annualValue);
  const years = Number(offer.years);
  const activation = Number(offer.activation);
  if (!partner || partner.renewal) return { ok: false, reason: "Patrocínio indisponível para renovar.", state };
  if (!Number.isSafeInteger(annualValue) || annualValue < 1_000_000 ||
      !Number.isInteger(years) || years < 1 || years > 3 ||
      !Number.isFinite(activation) || activation < 0 || activation > 100) {
    return { ok: false, reason: "Revise o valor, a duração e a ativação.", state };
  }
  const acceptance = Math.min(80, partner.annualValue / annualValue * 58) +
    next.brand * .18 + activation * .18 + years * 4 + ((partner.relationship ?? 60) - 60) * .23;
  if (acceptance < 88) return { ok: false, reason: "O parceiro pediu mais ativação ou um valor menor.", state };
  partner.renewal = negotiateExtension(next, partner, years, { annualValue, activation });
  markPreparation(next, "contracts");
  next.history.push({ week: next.week, type: "sponsor", text: `${partner.name} renovou até ${partner.renewal.until}.` });
  return { ok: true, reason: `Patrocínio ${partner.name} renovado.`, state: finalize(next) };
}

export function signSponsor(state, sponsorId, offer) {
  const next = deepCopy(state);
  const sponsor = next.sponsorPipeline.find(item => item.id === sponsorId);
  if (!sponsor) return { ok: false, reason: "Proposta indisponível.", state };
  if (next.sponsorContracts.some(contract => contract.exclusivity === sponsor.exclusivity)) return { ok: false, reason: "Conflito de exclusividade comercial.", state };
  const annualValue = Number(offer.annualValue);
  const years = Number(offer.years);
  const activation = Number(offer.activation);
  if (!Number.isSafeInteger(annualValue) || annualValue < 1_000_000 ||
      !Number.isInteger(years) || years < 1 || years > 3 ||
      !Number.isFinite(activation) || activation < 0 || activation > 100) {
    return { ok: false, reason: "Valor, duração ou ativação do patrocínio inválidos.", state };
  }
  const commercial = next.team.staff.find(item => item.department === "Comercial")?.rating || 55;
  const valueScore = clamp((sponsor.annualValue / annualValue) * 38, 0, 60);
  const packageScore = activation * 0.18 + commercial * 0.22 + next.brand * 0.16 + next.manager.attributes.negotiation * 0.16 + years * 3;
  const threshold = sponsor.demand + 34 + seededRandom(`${sponsorId}:${next.week}:${annualValue}`) * 18;
  if (valueScore + packageScore < threshold) {
    next.history.push({ week: next.week, type: "sponsor", text: `${sponsor.name} recusou a contraproposta.` });
    return { ok: false, reason: "O patrocinador recusou valor e contrapartidas.", state: finalize(next) };
  }
  const upfront = Math.round(sponsor.upfront * (annualValue / sponsor.annualValue));
  next.cash += upfront;
  next.sponsorContracts.push({ ...sponsor, annualValue, ...startingContract(next, years), activation, signedWeek: next.seasonSummary?.completed ? 0 : next.week, effectiveSeason: contractStartSeason(next), relationship: 60, paymentsReceived: upfront, installmentSchedule: 1 });
  next.sponsorPipeline = next.sponsorPipeline.filter(item => item.id !== sponsorId);
  next.financialLog.push({ week: next.week, category: `Assinatura: ${sponsor.name}`, amount: upfront, includedInCap: false });
  next.brand = clamp(next.brand + 2);
  next.boardConfidence = clamp(next.boardConfidence + 3);
  next.history.push({ week: next.week, type: "sponsor", text: `${sponsor.name} tornou-se parceiro por ${years} temporada(s).` });
  return { ok: true, reason: `Contrato assinado. ${money(upfront)} entraram no caixa.`, state: finalize(next) };
}

export function updateBudgets(state, budgets) {
  const next = deepCopy(state);
  const values = Object.fromEntries(Object.entries(budgets).map(([key, value]) => [key, Math.max(0, Number(value))]));
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);
  if (total > next.costCap.limit * 0.86) return { ok: false, reason: "O plano compromete margem insuficiente no teto de custos.", state };
  next.budgets = values;
  next.costCap.committed = Math.round(total * Math.max(0, LAST_PAYMENT_WEEK - next.week) / 52);
  next.history.push({ week: next.week, type: "finance", text: `Orçamento anual replanejado para ${money(total)}.` });
  return { ok: true, reason: "Orçamento atualizado e compromissos recalculados.", state: finalize(next) };
}

export function launchCampaign(state, investment) {
  const next = deepCopy(state);
  const amount = Number(investment);
  if (!Number.isSafeInteger(amount) || amount < 100_000 || next.cash < amount) return { ok: false, reason: "Investimento inválido ou caixa insuficiente.", state };
  const commercial = next.team.staff.find(item => item.department === "Comercial")?.rating || 50;
  const gain = Math.max(1, Math.round(Math.log10(amount / 75_000) * (commercial / 28)));
  next.cash -= amount;
  next.brand = clamp(next.brand + gain);
  next.seasonWork.campaignSpend += amount;
  next.financialLog.push({ week: next.week, category: "Campanha de marca", amount: -amount, includedInCap: false });
  next.history.push({ week: next.week, type: "marketing", text: `Campanha de ${money(amount)} elevou a marca em ${gain} ponto(s).` });
  return { ok: true, reason: `Campanha concluída: marca +${gain}.`, state: finalize(next) };
}

function processWeek(next) {
  const weeklyPayroll = Math.round(payroll(next) / 52);
  const operating = Math.round(Object.values(next.budgets).reduce((sum, value) => sum + value, 0) / 52);
  const sponsorIncome = next.sponsorContracts.reduce((sum, contract) => {
    const installment = sponsorInstallment(contract, next.week, next.season);
    contract.paymentsReceived += installment;
    return sum + installment;
  }, 0);
  next.cash += sponsorIncome - weeklyPayroll - operating;
  next.costCap.spent += operating;
  next.costCap.committed = Math.max(0, next.costCap.committed - operating);
  next.financialLog.push({ week: next.week, category: "Folha semanal", amount: -weeklyPayroll, includedInCap: false });
  next.financialLog.push({ week: next.week, category: "Operação semanal", amount: -operating, includedInCap: true });
  if (sponsorIncome) next.financialLog.push({ week: next.week, category: "Parcelas de patrocínio", amount: sponsorIncome, includedInCap: false });
  for (const person of next.team.staff) {
    const support = next.budgets[person.department] || 4_000_000;
    person.fatigue = clamp(person.fatigue + 1.5 - support / 18_000_000);
    person.morale = clamp(person.morale + (support > 10_000_000 ? 0.35 : -0.2));
    next.departmentProgress[person.department] = (next.departmentProgress[person.department] || 0) + (person.rating * support / 90_000_000);
  }
  for (const project of next.technical.projects) project.weeksRemaining -= 1;
  const completed = next.technical.projects.filter(project => project.weeksRemaining <= 0);
  for (const project of completed) {
    next.technical.car[project.stat] = clamp(next.technical.car[project.stat] + project.expectedGain);
    next.technical.completedProjects.unshift({ ...project, completedWeek: next.week });
    next.history.push({ week: next.week, type: "engineering", text: `${project.label} concluído: +${project.expectedGain} no carro.` });
  }
  next.technical.projects = next.technical.projects.filter(project => project.weeksRemaining > 0);
  next.technical.researchPoints = Math.min(140, next.technical.researchPoints + Math.max(1, Math.round((next.team.staff.find(person => person.department === "Técnica")?.rating || 60) / 30)));
  const event = WEEKLY_EVENTS[Math.floor(seededRandom(`${next.saveId}:year:${next.season}:week:${next.week}`) * WEEKLY_EVENTS.length)];
  next.lastEvent = event;
  next.morale = clamp(Math.round(average(next.team.staff.map(item => item.morale))) + (event.morale || 0));
  next.cash += event.cash || 0;
  next.boardConfidence = clamp(next.boardConfidence + (event.confidence || 0) + (next.cash < 0 ? -6 : 0) - (budgetUsedPercent(next) > 92 ? 3 : 0));
  next.manager.reputation = clamp(next.manager.reputation + (event.reputation || 0));
  next.inbox.unshift({ id: `${event.id}-${next.season}-${next.week}`, week: next.week, title: event.title, text: event.text, read: false });
  next.inbox[0].senderId = event.id==="evt-audit"?"helena":event.id==="evt-ops"?"diego":"samuel";
  next.inbox[0].sector = event.id==="evt-audit"?"Finanças":event.id==="evt-ops"?"Mecânica":"Equipe";
  next.history.push({ week: next.week, type: "event", text: event.text });
  if (next.costCap.spent > next.costCap.limit) {
    next.boardConfidence = clamp(next.boardConfidence - 12);
    next.inbox.unshift({ id: `audit-${next.week}`, week: next.week, title: "Infração do teto", text: "Os custos incluídos superaram o limite da temporada.", read: false });
  }
  const goalScore=Math.round(((next.cash>0?100:0)+Math.min(100,staffAverage(next)/75*100)+Math.min(100,sponsorAnnual(next)/20_000_000*100))/3);
  next.contract ||= {warnings:0,objectiveScore:66,reviewWeek:13};
  next.careerOffers=(next.careerOffers||[]).filter(offer=>!offer.expiresWeek||offer.expiresWeek>=next.week);
  next.contract.objectiveScore=goalScore;
  if(next.week%13===0){
    const delta=goalScore>=70?4:goalScore<45?-10:-3;next.boardConfidence=clamp(next.boardConfidence+delta);
    if(goalScore<45){next.contract.warnings++;next.inbox.unshift({id:`warning-${next.season}-${next.week}`,week:next.week,day:next.calendar?.day,senderId:"camila",sector:"Conselho",title:`Advertência contratual ${next.contract.warnings}/3`,text:`Metas em ${goalScore}%. O próximo ciclo precisa mostrar caixa, equipe e receita compatíveis com o contrato.`,read:false});}
    next.contract.reviewWeek=next.week+13;
  }
  if([1,13,26,44].includes(next.week)&&next.manager.reputation>=48) generateCareerOffers(next);
  if (next.boardConfidence <= 18 || next.cash < -8_000_000 || next.contract.warnings>=3) dismissManager(next);
  return next;
}

function generateCareerOffers(next){
  const currentKey=next.team.id.replace("team-2026-","");
  next.careerOffers=Object.entries(TEAMS).filter(([key,team])=>key!==currentKey&&team.overall<=next.manager.reputation+32).sort((a,b)=>Math.abs(a[1].overall-next.team.overall)-Math.abs(b[1].overall-next.team.overall)).slice(0,3).map(([teamKey,team])=>({teamId:team.id,teamKey,teamName:team.name,confidence:clamp(50+Math.round((next.manager.reputation-team.overall)*.4)),autonomy:clamp(58+Math.round(next.manager.reputation*.22)),expiresWeek:next.week+4}));
  if(next.careerOffers.length)next.inbox.unshift({id:`offers-${next.season}-${next.week}`,week:next.week,day:next.calendar?.day,senderId:"samuel",sector:"RH",title:"Propostas de carreira",text:`${next.careerOffers.length} equipe(s) solicitaram conversa. As propostas ficam disponíveis por quatro semanas.`,read:false});
}

export function advanceDay(state) {
  if (state.seasonSummary?.completed) return startNextSeason(state);
  const next=deepCopy(state);
  if(next.status!=="employed")return {ok:false,reason:"Assine uma proposta para continuar.",state};
  next.calendar||={day:Math.max(1,(next.week-1)*7+1),nextRaceDay:Math.max(5,(next.week-1)*7+5),raceDue:false,label:"Segunda-feira"};
  if (next.technical.weekend.raceResult) return nextGrandPrix(state);
  if(next.calendar.raceDue&&!next.technical.weekend.raceResult){settlePreparation(next);return {ok:true,reason:`O ${next.technical.weekend.circuit.grandPrix} está pronto. Entre no fim de semana.`,state:finalize(next),launchWeekend:true};}
  next.calendar.day+=1;
  next.week=Math.floor((next.calendar.day-1)/7)+1;
  next.calendar.label=["Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado","Domingo"][(next.calendar.day-1)%7];
  if(next.calendar.day%7===1)processWeek(next);
  if (next.status !== "employed") return { ok: true, reason: "Contrato encerrado. Veja as propostas na carreira.", state: finalize(next) };
  if(next.calendar.day>=next.calendar.nextRaceDay&&!next.technical.weekend.raceResult){next.calendar.raceDue=true;next.technical.weekend.phase="race-weekend";settlePreparation(next);next.inbox.unshift({id:`gp-${next.season}-${next.technical.weekend.round}-${next.calendar.day}`,week:next.week,day:next.calendar.day,senderId:"lara",sector:"Engenharia",title:"Fim de semana de corrida",text:`Box preparado para ${next.technical.weekend.circuit.grandPrix}. Treinos, classificação e corrida estão liberados.`,read:false});return {ok:true,reason:`Chegamos ao ${next.technical.weekend.circuit.grandPrix}.`,state:finalize(next),launchWeekend:true};}
  const notices={2:["helena","Finanças","Fluxo de caixa atualizado","O fechamento diário confirma que folha e operação permanecem dentro do plano."],3:["marcos","Marketing","Ativações comerciais","Há oportunidades de ativação para os parceiros antes do próximo GP."],4:["mei","Clima","Previsão inicial","A previsão do fim de semana foi atualizada; confirme compostos quando a pista abrir."]};
  const note=next.week===1 ? notices[next.calendar.day%7] : null;if(note)next.inbox.unshift({id:`day-${next.season}-${next.calendar.day}`,week:next.week,day:next.calendar.day,senderId:note[0],sector:note[1],title:note[2],text:note[3],read:false});
  return {ok:true,reason:`${next.calendar.label}, dia ${next.calendar.day}.`,state:finalize(next),launchWeekend:false};
}

export function advanceWeek(state) {
  if (state.seasonSummary?.completed) return { ok: false, reason: "A temporada já foi encerrada.", state };
  const next=deepCopy(state);
  if(next.status!=="employed")return {ok:false,reason:"Assine uma proposta para continuar.",state};
  next.week+=1;processWeek(next);
  return {ok:true,reason:`Semana ${next.week} processada.`,state:finalize(next)};
}

function dismissManager(next) {
  next.status = "unemployed";
  next.history.push({ week: next.week, type: "career", text: `O conselho encerrou o contrato de ${next.manager.name}.` });
  next.careerOffers = Object.values(TEAMS).filter(team => team.id !== next.team.id).map(team => ({ teamId: team.id, teamKey: Object.keys(TEAMS).find(key => TEAMS[key].id === team.id), teamName: team.name, confidence: 55, autonomy: 62 }));
}

export function acceptCareerOffer(state, teamKey) {
  const next = deepCopy(state);
  const team = TEAMS[teamKey];
  if (!team || !next.careerOffers.some(offer => offer.teamKey === teamKey)) return { ok: false, reason: "Proposta indisponível.", state };
  const incoming = deepCopy(team);
  const performance = clamp(next.team.overall + average(Object.values(next.technical.car)) -
    average(Object.values(createTechnicalState(next.team).car)), 58, 98);
  exchangeTeams(next, incoming, performance);
  const currentWeekend = next.technical.weekend;
  const previousTelemetry = next.technical.lastTelemetry;
  next.team = incoming;
  next.technical = { ...createTechnicalState(incoming), weekend: currentWeekend, lastTelemetry: previousTelemetry };
  next.cash = incoming.cash;
  next.sponsorContracts = [];
  next.sponsorPipeline = deepCopy(SPONSORS);
  next.seasonWork = { campaignSpend: 0 };
  next.seasonPlan = makeSeasonPlan(next);
  if (next.gpObjective?.status === "open") prepareObjective(next);
  next.boardConfidence = incoming.boardConfidence;
  next.status = "employed";
  next.careerOffers = [];
  next.contract = { warnings: 0, objectiveScore: incoming.boardConfidence, reviewWeek: next.week + 13 };
  const fullGrid = new Set([...incoming.drivers, ...Object.values(next.paddock.rivals).flatMap(rival=>rival.drivers)]
    .map(driver=>driver.id));
  next.driverMarket = next.driverMarket.filter(driver=>!fullGrid.has(driver.id));
  next.inbox.unshift({id:`new-team-${teamKey}-${next.week}`,week:next.week,day:next.calendar?.day,senderId:"vale",sector:"Tutorial",title:`Novo desafio: ${team.name}`,text:`Contrato assinado. O carro, pilotos e funcionários agora refletem a estrutura da ${team.name}; o campeonato e o calendário foram preservados.`,read:false});
  next.history.push({ week: next.week, type: "career", text: `${next.manager.name} assumiu ${team.name}.` });
  return { ok: true, reason: `Novo contrato assinado com ${team.name}.`, state: finalize(next) };
}

export function finalize(state) {
  state.updatedAt = new Date().toISOString();
  state.gameVersion = GAME_VERSION;
  return state;
}

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isName = value => typeof value === "string" && value.trim().length > 0;
const isNumber = value => typeof value === "number" && Number.isFinite(value);

function validateCareer(candidate) {
  const invalid = () => { throw new Error("Save de carreira inválido ou incompleto."); };
  if (!isRecord(candidate) || !isRecord(candidate.team) || !isRecord(candidate.manager)) invalid();
  const { team, manager } = candidate;
  if (!Object.values(TEAMS).some(item => item.id === team.id) ||
      !isName(manager.name) || !isName(candidate.saveId) ||
      !["employed", "unemployed"].includes(candidate.status) ||
      !Number.isSafeInteger(candidate.week) || candidate.week < 1 ||
      ![candidate.cash, candidate.brand, candidate.boardConfidence].every(isNumber) ||
      ![candidate.budgets, candidate.costCap, candidate.departmentProgress, manager.attributes, team.board].every(isRecord)) invalid();

  const people = person => isRecord(person) && isName(person.id) && isName(person.name) &&
    isNumber(person.rating) && isNumber(person.salary);
  if (!isName(team.name) || !isNumber(team.overall) ||
      ![candidate.costCap.limit, candidate.costCap.spent, candidate.costCap.committed].every(isNumber) ||
      !Object.values(candidate.budgets).every(isNumber)) invalid();
  if (!Array.isArray(team.drivers) || team.drivers.length !== 2 || !team.drivers.every(people) ||
      new Set(team.drivers.map(driver => driver.id)).size !== 2 ||
      !Array.isArray(team.staff) || !team.staff.every(people) ||
      !Array.isArray(team.targets) || !team.targets.every(isRecord)) invalid();

  for (const key of ["inbox", "history", "financialLog", "sponsorContracts", "staffMarket", "sponsorPipeline"]) {
    if (!Array.isArray(candidate[key]) || !candidate[key].every(isRecord)) invalid();
  }
  for (const key of ["trophies", "driverMarket", "careerOffers"]) {
    if (candidate[key] != null && (!Array.isArray(candidate[key]) || !candidate[key].every(isRecord))) invalid();
  }
  for (const key of ["technical", "calendar", "championship", "preferences", "contract", "simulation"]) {
    if (candidate[key] != null && !isRecord(candidate[key])) invalid();
  }
  if (candidate.technical?.weekend != null && !isRecord(candidate.technical.weekend)) invalid();
  if (candidate.calendar && (!Number.isSafeInteger(candidate.calendar.day) || candidate.calendar.day < 1 ||
      !Number.isSafeInteger(candidate.calendar.nextRaceDay) || typeof candidate.calendar.raceDue !== "boolean")) invalid();
  if (candidate.championship && (!isRecord(candidate.championship.drivers) ||
      !Object.values(candidate.championship.drivers).every(isRecord) ||
      !isRecord(candidate.championship.constructors) ||
      !Object.values(candidate.championship.constructors).every(isRecord) ||
      !Array.isArray(candidate.championship.rounds) || !candidate.championship.rounds.every(isRecord))) invalid();
}

export function migrateSave(candidate) {
  if (!isRecord(candidate)) throw new Error("Save inválido.");
  candidate.schemaVersion ??= 1;
  if (!Number.isInteger(candidate.schemaVersion) || candidate.schemaVersion < 1) throw new Error("Versão do save inválida.");
  if (candidate.schemaVersion > SCHEMA_VERSION) throw new Error("Save criado por versão mais nova.");
  validateCareer(candidate);
  if (!Number.isInteger(candidate.season) || candidate.season < RULESET.season) candidate.season = RULESET.season;
  if (!Array.isArray(candidate.seasonHistory)) candidate.seasonHistory = [];
  candidate.seasonHistory = candidate.seasonHistory.filter(item => isRecord(item) && Number.isInteger(item.season));
  for (const item of [...candidate.team.drivers, ...candidate.team.staff, ...candidate.sponsorContracts]) {
    normalizeContract(item, candidate.season);
  }
  if (!candidate.technical) candidate.technical = createTechnicalState(candidate.team || TEAMS.mercedes);
  candidate.technical.car ||= { aero: 70, chassis: 70, power: 70, reliability: 72 };
  candidate.technical.projects ||= [];
  candidate.technical.completedProjects ||= [];
  candidate.technical.researchPoints ??= 8;
  candidate.technical.factoryCapacity ??= 2;
  candidate.technical.setup ||= { frontWing: 50, rearWing: 50, suspension: 50, brakeBalance: 55 };
  candidate.technical.weekend ||= { round: 0, phase: "factory", circuit: CIRCUITS_2026[0], practiceRuns: [], telemetry: null, qualifying: null };
  const currentCircuit = CIRCUITS_2026.find(item => item.id === candidate.technical.weekend.circuit?.id) || CIRCUITS_2026[candidate.technical.weekend.round || 0] || CIRCUITS_2026[0];
  candidate.technical.weekend.circuit = currentCircuit;
  candidate.technical.weekend.round = CIRCUITS_2026.findIndex(item => item.id === currentCircuit.id);
  const weekend = candidate.technical.weekend;
  weekend.practiceRuns ??= [];
  if (!Array.isArray(weekend.practiceRuns) ||
      !weekend.practiceRuns.every(run => isRecord(run) && typeof run.session === "string") ||
      !["car", "setup"].every(key => isRecord(candidate.technical[key]) && Object.values(candidate.technical[key]).every(isNumber)) ||
      !["projects", "completedProjects"].every(key => Array.isArray(candidate.technical[key]) && candidate.technical[key].every(isRecord)) ||
      !["qualifying", "raceResult", "sprintResult"].every(key => weekend[key] == null ||
        (Array.isArray(weekend[key]) && weekend[key].every(isRecord)))) {
    throw new Error("O save contém dados inválidos de engenharia ou pista.");
  }
  candidate.trophies ||= [];
  candidate.driverMarket ||= [];
  hydratePaddock(candidate);
  const historic = candidate.seasonHistory;
  const tracked = candidate.careerTotals;
  candidate.careerTotals = {
    seasons: Number.isSafeInteger(tracked?.seasons) ? Math.max(historic.length,tracked.seasons) : historic.length,
    titles: Number.isSafeInteger(tracked?.titles) ? tracked.titles :
      historic.filter(item=>item.constructorChampion?.name && item.constructorChampion.name===item.teamName).length,
  };
  if (!Number.isInteger(candidate.seasonPlan?.position) || candidate.seasonPlan.position < 1 || candidate.seasonPlan.position > 11) {
    candidate.seasonPlan = makeSeasonPlan(candidate, historic.at(-1)?.position ?? null);
  }
  if (!isNumber(candidate.seasonWork?.campaignSpend)) candidate.seasonWork = { campaignSpend: 0 };
  candidate.calendar ||= { day: Math.max(1,(candidate.week-1)*7+1), nextRaceDay: Math.max(5,(candidate.week-1)*7+5), raceDue: candidate.technical.weekend.phase==="race-weekend", label: "Segunda-feira" };
  candidate.championship ||= { drivers: Object.fromEntries(DRIVERS_2026.filter(d=>d.teamId).map(d=>[d.id,{driverId:d.id,name:d.name,teamId:d.teamId,points:0,wins:0}])), constructors: Object.fromEntries(Object.keys(TEAMS).map(k=>[k,{teamId:k,name:TEAMS[k].name,points:0,wins:0}])), rounds: [] };
  if (!weekend.raceResult && candidate.championship.rounds.some(round => round.circuitId === currentCircuit.id)) {
    weekend.raceResult = [];
    weekend.phase = "completed";
    candidate.calendar.raceDue = false;
  }
  if (!weekend.raceResult && (weekend.practiceRuns.length || weekend.qualifying || weekend.sprintResult)) {
    candidate.calendar.raceDue = true;
  }
  candidate.preferences ||= {fontScale:100,highContrast:false,reducedMotion:false};
  candidate.tutorial ||= {active:false,step:0,completed:true};
  candidate.contract ||= {warnings:0,objectiveScore:candidate.boardConfidence,reviewWeek:candidate.week+13};
  candidate.careerOffers ||= [];
  candidate.simulation ||= {completedRaces:candidate.championship?.rounds?.length||0,completedSprints:0,safetyCars:0,virtualSafetyCars:0,redFlags:0,retirements:0,penalties:0};
  candidate.seasonSummary ||= null;
  candidate.technical.weekend.sprintResult ||= null;
  for(const message of candidate.inbox||[]){message.senderId||="vale";message.sector||="Equipe";message.day??=candidate.calendar.day;}
  if (!candidate.sponsorPipeline?.length || candidate.sponsorPipeline.some(item => /^spn-0/.test(item.id))) candidate.sponsorPipeline = deepCopy(SPONSORS);
  for (const contract of candidate.sponsorContracts) {
    if (!isNumber(contract.annualValue) || !isNumber(contract.paymentsReceived) ||
        !Number.isSafeInteger(contract.signedWeek) || contract.signedWeek < 0) {
      throw new Error("O save contém um patrocínio inválido.");
    }
    if (contract.installmentSchedule === 1) continue;
    // A versão antiga gravava a entrada, mas não atualizava o campo ao pagar cada semana.
    const oldBalance = Math.max(0, contract.annualValue - contract.paymentsReceived);
    let historicalPayments = 0;
    for (let week = contract.signedWeek + 1; week <= Math.min(candidate.week, 52); week++) {
      historicalPayments += Math.round(oldBalance / Math.max(1, 52 - week));
    }
    historicalPayments += Math.max(0, candidate.week - Math.max(52, contract.signedWeek)) * oldBalance;
    contract.paymentsReceived = Math.min(contract.annualValue, contract.paymentsReceived + historicalPayments);
    contract.installmentSchedule = 1;
  }
  if (!candidate.gpObjective || candidate.gpObjective.season !== candidate.season ||
      candidate.gpObjective.round !== candidate.technical.weekend.round) {
    const goal = prepareObjective(candidate);
    if (candidate.calendar.raceDue || candidate.technical.weekend.raceResult) goal.status = "missed";
  }
  candidate.team.wikiTitle ||= Object.values(TEAMS).find(team => team.id === candidate.team.id)?.wikiTitle;
  for (const driver of candidate.team.drivers || []) driver.wikiTitle ||= driver.name.replaceAll(" ", "_");
  for (const driver of candidate.driverMarket || []) if (driver.official) driver.wikiTitle ||= driver.name.replaceAll(" ", "_");
  candidate.schemaVersion = SCHEMA_VERSION;
  if (!Number.isFinite(Date.parse(candidate.updatedAt))) {
    candidate.updatedAt = Number.isFinite(Date.parse(candidate.createdAt)) ? candidate.createdAt : new Date().toISOString();
  }
  candidate.gameVersion = GAME_VERSION;
  if (candidate.seasonSummary?.completed || (weekend.round === CIRCUITS_2026.length - 1 && weekend.raceResult)) {
    const transition = startNextSeason(candidate);
    if (transition.ok) return transition.state;
  }
  pruneCareer(candidate);
  return candidate;
}
