import assert from "node:assert/strict";
import test from "node:test";
import { activeObjective, expiringContracts } from "../career-cycle.mjs";
import { acceptCareerOffer, advanceDay, createCareer, launchCampaign, migrateSave, nextGrandPrix, rankStandings, recordRaceResult,
  renewPerson, renewSponsor, signSponsor, startNextSeason, updateSetup } from "../engine.mjs";
import { CIRCUITS_2026 } from "../data/game-data.mjs";
import { driverGrid } from "../live-weekend.mjs";

const create = () => createCareer({ name: "Vale", origin: "executivo", teamId: "mercedes" });

function finishOne(state, leadTeam) {
  let grid = driverGrid(state, state.technical.weekend.circuit);
  if (leadTeam) {
    const own = state.team.id.replace("team-2026-", "");
    const priority = driver => driver.teamId === leadTeam ? 0 : driver.teamId === own ? 2 : 1;
    grid = grid.sort((a,b) => priority(a)-priority(b));
  }
  const rows = grid.map((driver,index) => ({
    driverId: driver.id, name: driver.name, teamId: driver.teamId, position: index + 1, status: "FINISHED",
  }));
  const active = { ...state, calendar: { ...state.calendar, raceDue: true } };
  const outcome = recordRaceResult(active, rows, { season: state.season, circuitId: state.technical.weekend.circuit.id });
  assert.equal(outcome.ok, true);
  return outcome.state;
}

function finishSeason(state, leadTeam) {
  let current = state;
  const year = state.season;
  for (let round = current.technical.weekend.round; round < CIRCUITS_2026.length; round++) {
    current = finishOne(current, leadTeam);
    if (current.season === year) current = nextGrandPrix(current).state;
  }
  assert.equal(current.season, year + 1);
  return current;
}

test("a temporada seguinte preserva carreira, troféus, P&D e histórico e reinicia campeonato", () => {
  let career = create();
  career.technical.car.aero += 5;
  career.technical.projects.push({ id: "qa", areaId: "aero", weeksRemaining: 2, expectedGain: 4 });
  const previous = career;
  const state = finishSeason(career);  assert.equal(state.season, 2027);
  assert.equal(state.calendar.day, 1);
  assert.equal(state.technical.weekend.round, 0);
  assert.equal(state.trophies.length, 23);
  assert.equal(state.seasonHistory[0].championship.rounds.length, 23);
  assert.ok(Object.values(state.championship.drivers).every(driver => driver.points === 0));
  assert.equal(state.championship.rounds.length, 0);
  assert.equal(state.technical.car.aero, previous.technical.car.aero);
  assert.deepEqual(state.technical.projects, previous.technical.projects);
  assert.equal(state.costCap.spent, 0);
  assert.ok(state.cash > previous.cash);
  assert.equal(state.team.drivers.length, 2);
  assert.ok(state.manager.reputation >= previous.manager.reputation);
  assert.equal(startNextSeason(state).ok, false);
  const restored = migrateSave(JSON.parse(JSON.stringify(state)));
  const first = finishOne(restored);
  assert.equal(first.championship.rounds[0].season, 2027);
  assert.equal(first.championship.rounds.length, 1);
});

test("renovação do titular vale a partir da virada e a saída repõe o assento", () => {
  const career = create();
  const driver = career.team.drivers[1];
  const salary = Math.round(driver.salary * 1.5);
  assert.equal(driver.contractUntil, 2026);
  assert.ok(expiringContracts(career).some(item => item.id === driver.id));
  assert.equal(renewPerson(career, driver.id, { salary: NaN, years: 2 }).ok, false);
  const signed = renewPerson(career, driver.id, { salary, years: 2 });
  assert.equal(signed.ok, true);
  assert.equal(signed.state.team.drivers[1].salary, driver.salary);
  assert.equal(signed.state.team.drivers[1].renewal.begins, 2027);
  assert.equal(renewPerson(signed.state, driver.id, { salary, years: 2 }).ok, false);
  const renewed = finishSeason(signed.state);
  assert.equal(renewed.team.drivers[1].id, driver.id);
  assert.equal(renewed.team.drivers[1].salary, salary);
  assert.equal(renewed.team.drivers[1].contractUntil, 2028);
  const expired = finishSeason(career);
  assert.notEqual(expired.team.drivers[1].id, driver.id);
  assert.equal(expired.team.drivers[1].contractUntil, 2027);
  const grid = driverGrid(expired, expired.technical.weekend.circuit);
  assert.equal(new Set(grid.map(person=>person.id)).size, 22);
  assert.equal(grid.filter(person=>person.controlled).length, 2);
});

test("parceiro renovado começa novo ano com parcelas zeradas e vencido volta ao mercado", () => {
  const state = create();
  const partner = state.sponsorPipeline[0];
  const contract = signSponsor(state, partner.id, { annualValue: 1_000_000, years: 1, activation: 100 });
  assert.equal(contract.ok, true);
  const offer = { annualValue: 1_000_000, years: 2, activation: 100 };
  const extension = renewSponsor(contract.state, partner.id, offer);
  assert.equal(extension.ok, true);
  assert.equal(extension.state.sponsorContracts[0].contractUntil, 2026);
  const final = finishSeason(extension.state);
  assert.ok(final.financialLog.some(item=>item.category==="Acerto de patrocínios"));
  const renewed = final.sponsorContracts[0];
  assert.equal(renewed.contractUntil, 2028);
  assert.equal(renewed.paymentsReceived, 0);
  assert.equal(renewed.effectiveSeason, 2027);
  const expired = finishSeason(contract.state);
  assert.equal(expired.sponsorContracts.length, 0);
  assert.ok(expired.sponsorPipeline.some(candidate=>candidate.id===partner.id));
  assert.equal(launchCampaign(state, 500_000).ok, true);
});

test("metas mudam entre GPs, pagam uma vez e não travam a etapa quando ignoradas", () => {
  let state = create();
  assert.equal(activeObjective(state).type, "setup");
  state = updateSetup(state, { ...state.technical.setup, frontWing: 61 }).state;
  const initial = state.cash, reward = activeObjective(state).reward;
  while (!state.calendar.raceDue) state = advanceDay(state).state;
  assert.equal(activeObjective(state).status, "earned");
  assert.equal(state.cash, initial + reward);
  state = advanceDay(state).state;
  assert.equal(state.cash, initial + reward);
  state = nextGrandPrix(finishOne(state)).state;
  assert.equal(activeObjective(state).type, "development");
  while (!state.calendar.raceDue) state = advanceDay(state).state;
  assert.equal(activeObjective(state).status, "missed");
  assert.equal(state.calendar.raceDue, true);
});

test("save v4.5 parado na pré-temporada abre automaticamente e não repete os pagamentos", () => {
  const prior = create();
  prior.schemaVersion = 6;
  prior.seasonSummary = { season: 2026, completed: true, position: 2 };
  delete prior.paddock;
  delete prior.careerTotals;
  for (const person of [...prior.team.drivers, ...prior.team.staff]) delete person.contractUntil;
  const migrated = migrateSave(prior);
  assert.equal(migrated.season, 2027);
  assert.equal(migrated.seasonHistory.length, 1);
  const again = migrateSave(JSON.parse(JSON.stringify(migrated)));
  assert.equal(again.season, 2027);
  assert.equal(again.cash, migrated.cash);
  assert.equal(again.financialLog.filter(item=>item.category.includes("Distribuição")).length,1);
});

test("72 temporadas mantêm 22 assentos, trocam pilotos e conservam totais com save limitado", () => {
  let state = create();
  const originalRival = state.paddock.rivals.ferrari.overall;
  let retirements = 0;
  let regulationCycles = 0;
  for (let index = 0; index < 72; index++) {
    state = finishSeason(state, "mercedes");
    retirements += state.seasonBrief.retired.length;
    regulationCycles += Number(state.seasonBrief.newRules);
    const grid = driverGrid(state, CIRCUITS_2026[0]);
    assert.equal(grid.length, 22);
    assert.equal(new Set(grid.map(driver=>driver.id)).size, 22);
    assert.equal(grid.filter(driver=>driver.controlled).length,2);
    assert.ok(state.driverMarket.every(driver=>!grid.some(active=>active.id===driver.id)));
    state = migrateSave(JSON.parse(JSON.stringify(state)));
  }
  assert.equal(state.season, 2098);
  assert.equal(state.careerTotals.seasons,72);
  assert.equal(state.careerTotals.titles,72);
  assert.equal(state.seasonHistory.length,60);
  assert.equal(state.seasonHistory.filter(item=>item.championship).length,5);
  assert.ok(new Blob([JSON.stringify(state)]).size < 500_000);
  assert.ok(retirements > 25 && regulationCycles === 18);
  assert.notEqual(state.paddock.rivals.ferrari.overall, originalRival);
});

test("metas de construtores afetam orçamento e conselho e uma demissão mantém o jogo disponível", () => {
  const career = create();
  const good = finishSeason(career, "mercedes");
  const badStart = { ...career, boardConfidence: 12, seasonPlan: { position: 1, previousPosition: null } };
  const bad = finishSeason(badStart, "ferrari");
  assert.ok(good.seasonBrief.funding > bad.seasonBrief.funding);
  assert.ok(good.boardConfidence > bad.boardConfidence);
  assert.equal(bad.status, "unemployed");
  assert.ok(bad.careerOffers.length > 0);
  const offer = bad.careerOffers.find(item=>item.teamKey==="ferrari");
  const otherTeam = acceptCareerOffer(bad,offer.teamKey).state;
  assert.equal(otherTeam.status,"employed");
  assert.equal(otherTeam.season,2027);
  const grid = driverGrid(otherTeam,CIRCUITS_2026[0]);
  assert.equal(new Set(grid.map(driver=>driver.id)).size,22);
  assert.deepEqual(otherTeam.team.drivers,bad.paddock.rivals.ferrari.drivers);
});

test("empates em pontos e vitórias usam melhores posições seguintes", () => {
  const rows = rankStandings({
    a: { name: "A", points: 30, wins: 1, finishes: [1,0,1] },
    b: { name: "B", points: 30, wins: 1, finishes: [1,1,0] },
  });
  assert.equal(rows[0].name,"B");
});
