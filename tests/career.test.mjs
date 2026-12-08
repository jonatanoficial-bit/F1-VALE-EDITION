import assert from "node:assert/strict";
import test from "node:test";
import { CIRCUITS_2026, DEVELOPMENT_AREAS } from "../data/game-data.mjs";
import {
  advanceDay, advanceWeek, createCareer, migrateSave, nextGrandPrix, nextSponsorIncome,
  recordRaceResult, recordSprintResult, signDriver, signSponsor, startDevelopment,
} from "../engine.mjs";
import { driverGrid, developedCarRating, calculatePitTiming, rankRaceDrivers } from "../live-weekend.mjs";
import { readCareer, writeCareer } from "../career-storage.mjs";

const create = () => createCareer({ name: "Auditoria Vale", teamId: "mercedes", origin: "executivo" });
const saveKey = "f1-vale-gold-edition:career:v1";
const backupKey = saveKey + ":backup";
function memoryStorage() {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test("migra carreira antiga sem perder identidade, caixa e data", () => {
  const original = create();
  const { technical, calendar, championship, preferences, ...old } = original;
  old.schemaVersion = 1;
  const migrated = migrateSave(old);
  assert.equal(migrated.updatedAt, original.updatedAt);
  assert.equal(migrated.cash, original.cash);
  assert.equal(migrated.team.id, original.team.id);
  assert.equal(migrated.calendar.day, 1);
  assert.throws(() => migrateSave({ schemaVersion: 1 }), /inválido/i);
  assert.throws(() => migrateSave({ ...original, schemaVersion: 1000 }), /mais nova/);
});

test("recupera backup válido e não o substitui por save corrompido", () => {
  const storage = memoryStorage();
  const career = writeCareer(storage, create());
  writeCareer(storage, { ...career, cash: career.cash + 50 });
  storage.setItem(saveKey, "{");
  const recovered = readCareer(storage);
  assert.equal(recovered.recovered, true);
  assert.equal(recovered.career.cash, career.cash);
  const backup = storage.getItem(backupKey);
  writeCareer(storage, recovered.career);
  assert.equal(storage.getItem(backupKey), backup);
  assert.equal(readCareer(storage).recovered, false);
  const setItem = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === saveKey) throw new Error("disco indisponível");
    setItem(key, value);
  };
  assert.throws(() => writeCareer(storage, { ...career, cash: 1 }), /disco/);
  assert.equal(readCareer(storage).career.cash, career.cash);
});

test("liquida parcelas no valor anual e migra parcelas anteriores sem alterar caixa", () => {
  let career = create();
  const offer = { annualValue: 1_000_000, years: 3, activation: 100 };
  const sponsor = career.sponsorPipeline[0];
  assert.equal(signSponsor(career, sponsor.id, { ...offer, annualValue: NaN }).ok, false);
  const signed = signSponsor(career, sponsor.id, offer);
  assert.equal(signed.ok, true);
  career = signed.state;
  const anticipated = nextSponsorIncome(career);
  assert.ok(anticipated > 0);
  career = advanceWeek(career).state;
  assert.equal(career.sponsorContracts[0].paymentsReceived, 300_000 + anticipated);
  for (let week = 3; week <= 53; week++) {
    career.status = "employed";
    career.cash = 100_000_000;
    career = advanceWeek(career).state;
  }
  assert.equal(career.sponsorContracts[0].paymentsReceived, offer.annualValue);
  assert.equal(nextSponsorIncome(career), 0);
  const legacy = signed.state;
  delete legacy.sponsorContracts[0].installmentSchedule;
  legacy.week = 2;
  const oldCash = legacy.cash;
  assert.equal(migrateSave(legacy).sponsorContracts[0].paymentsReceived, 314_000);
  assert.equal(legacy.cash, oldCash);
});

test("o grid tem 22 pilotos únicos e reflete contratação real e fictícia", () => {
  for (const index of [0, 1]) {
    const initial = create();
    const target = initial.driverMarket[index];
    const hire = signDriver(initial, target.id, { salary: target.salary * 2, years: 3, seat: 0 });
    assert.equal(hire.ok, true);
    const grid = driverGrid(migrateSave(hire.state), CIRCUITS_2026[0]);
    assert.equal(grid.length, 22);
    assert.equal(new Set(grid.map(driver => driver.id)).size, 22);
    assert.equal(grid.filter(driver => driver.controlled).length, 2);
    assert.equal(grid.find(driver => driver.id === target.id).teamId, "mercedes");
    assert.equal(grid.some(driver => driver.id === initial.team.drivers[0].id), false);
  }
});

test("P&D concluído melhora o índice do carro e respeita o teto", () => {
  const base = create(), circuit = CIRCUITS_2026[0];
  const area = DEVELOPMENT_AREAS.find(item => item.stat === "aero");
  let updated = startDevelopment(base, area.id).state;
  assert.equal(developedCarRating(updated, circuit), developedCarRating(base, circuit));
  for (let index = 0; index < area.duration; index++) updated = advanceWeek(updated).state;
  assert.ok(developedCarRating(updated, circuit) > developedCarRating(base, circuit));
  base.costCap.spent = base.costCap.limit;
  assert.equal(startDevelopment(base, area.id).ok, false);
});

test("temporada sequencial com 23 GPs, seis Sprints e encerramento idempotente", () => {
  let career = create();
  assert.equal(nextGrandPrix(career).ok, false);
  for (const circuit of CIRCUITS_2026) {
    assert.equal(career.technical.weekend.circuit.id, circuit.id);
    while (!career.calendar.raceDue) {
      career.cash = 100_000_000;
      career.boardConfidence = 95;
      career = advanceDay(career).state;
    }
    assert.equal(advanceDay(career).launchWeekend, true);
    const grid = driverGrid(career, circuit);
    const rows = grid.map((driver, index) => ({
      driverId: driver.id, name: driver.name, teamId: driver.teamId,
      position: index + 1, status: index === 21 ? "DNF" : "FINISHED",
    }));
    if (circuit.sprint) {
      career = recordSprintResult(career, rows).state;
      assert.equal(recordSprintResult(career, rows).ok, false);
    }
    const meta = { season: career.season, circuitId: circuit.id };
    const race = recordRaceResult(career, rows, meta);
    assert.equal(race.ok, true);
    career = race.state;
    assert.equal(recordRaceResult(career, rows, meta).ok, false);
    career = migrateSave(JSON.parse(JSON.stringify(career)));
    if (!race.seasonComplete) {
      assert.equal(career.technical.weekend.raceResult[0].points, 25);
      career = nextGrandPrix(career).state;
    }
  }
  assert.equal(career.championship.rounds.length, 0);
  assert.equal(career.seasonHistory[0].championship.rounds.length, 23);
  assert.equal(career.trophies.length, 23);
  assert.equal(career.simulation.completedSprints, 6);
  assert.equal(career.season, 2027);
  assert.equal(nextGrandPrix(career).ok, false);
  assert.equal(advanceDay(career).ok, true);
});

test("tempo dos boxes compõe entrada, serviço e saída e penalidade altera posição", () => {
  const pit = calculatePitTiming({ pitLoss: 22, teamId: "mercedes" });
  assert.equal(pit.total, pit.entry + pit.service + pit.exit);
  const cars = [{ id: 1, progress: 50.04, penalty: 10 }, { id: 2, progress: 50 }, { id: 3, progress: 60, retired: true }];
  assert.deepEqual(rankRaceDrivers(cars, 100).map(driver => driver.id), [2, 1, 3]);
});
