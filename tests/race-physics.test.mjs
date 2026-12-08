import assert from "node:assert/strict";
import test from "node:test";
import { CIRCUITS_2026 } from "../data/game-data.mjs";
import { buildTrackModel, classifyFinish, COMPOUNDS, driveStep, initializeCar,
  intervalAtGate, newTiming, recordTiming, sampleTyreGrip, stintFuel } from "../race-physics.mjs";
import { telemetryCsv } from "../telemetry-report.mjs";

const track = buildTrackModel(CIRCUITS_2026[0]);
const makeCar = (compound = "MÉDIO", mode = "standard") => {
  const car = { progress: 0, compound, damage: 0, tyre: 100, paceMode: "normal",
    engineMode: mode, ersMode: "balanced", penalty: 0, retired: false, timing: newTiming(0, true) };
  initializeCar(car, stintFuel(track, 58));
  return car;
};
const environment = { performance: 1, trackTemp: 34, wetness: 0 };

function lap(car, conditions = environment) {
  let seconds = 0;
  while (car.progress < 1 && seconds < 300) {
    const previous = car.progress;
    car.progress += driveStep(car, track, .25, conditions);
    recordTiming(car, previous, car.progress, seconds, .25, true);
    seconds += .25;
  }
  return car.timing.last;
}

test("deslocamento integra velocidade em metros e mostra freada, aceleração e trocas de marcha", () => {
  const car = makeCar();
  let min = Infinity, max = 0, braking = false;
  for (let frame = 0; frame < 430; frame++) {
    const lastSpeed = car.velocity;
    const distance = driveStep(car, track, .25, environment);
    assert.ok(Math.abs(distance * track.metres - (lastSpeed + car.velocity) / 2 * .25) < 1e-8);
    assert.ok(car.ersMJ >= 0 && car.ersMJ <= 4);
    assert.ok(car.gear >= 1 && car.gear <= 8);
    car.progress += distance;
    min = Math.min(min, car.gear);
    max = Math.max(max, car.gear);
    braking ||= car.brake > 40;
  }
  assert.ok(braking && max >= 6 && min === 1);
});

test("cronometragem de três setores soma ao tempo de volta medido", () => {
  for (const circuit of CIRCUITS_2026) {
    const model = buildTrackModel(circuit);
    assert.ok(model.metres > 3300 && model.metres < 7100 && model.fuelPerLap > 0);
  }
  const car = makeCar();
  const result = lap(car);
  assert.equal(result.sectors.length, 3);
  assert.ok(Math.abs(result.sectors.reduce((sum, value) => sum + value, 0) - result.time) < .002);
  assert.ok(result.time > 75 && result.time < 120);
  assert.ok(result.valid && result.trace.length >= 50);
  assert.ok(result.trace.some(row => row[3] > 30));
});

test("composto de chuva melhora aderência no molhado e prejudica ritmo no seco", () => {
  assert.ok(sampleTyreGrip(COMPOUNDS.CHUVA, 74, 100, 70) > sampleTyreGrip(COMPOUNDS.MACIO, 74, 100, 70));
  assert.ok(lap(makeCar("MÉDIO")).time < lap(makeCar("CHUVA")).time);
  const wet = { ...environment, wetness: 68 };
  assert.ok(lap(makeCar("MÉDIO"), wet).time > lap(makeCar("CHUVA"), wet).time);
});

test("modos do motor alteram consumo de combustível e temperatura", () => {
  const conservative = makeCar("MÉDIO", "conserve");
  const attack = makeCar("MÉDIO", "push");
  lap(conservative);
  lap(attack);
  assert.ok(attack.fuelKg < conservative.fuelKg);
  assert.ok(attack.engineTemp > conservative.engineTemp);
});

test("gap usa a mesma passagem e a chegada respeita voltas e penalidades", () => {
  const a = { ...makeCar(), id: "primeiro", progress: 58, finishTime: 4900, penalty: 5 };
  const b = { ...makeCar(), id: "segundo", progress: 58, finishTime: 4902 };
  const c = { ...makeCar(), id: "retardatário", progress: 57, finishTime: 4900 };
  a.timing.passes = [{ gate: 99, time: 3400 }, { gate: 100, time: 3430 }];
  b.timing.passes = [{ gate: 99, time: 3402 }];
  assert.equal(intervalAtGate(b, a), 2);
  assert.deepEqual(classifyFinish([c, a, b]).map(driver => driver.id), ["segundo", "primeiro", "retardatário"]);
});

test("CSV tem amostras reais da simulação e não inclui nomes do save", () => {
  const best = lap(makeCar());
  const csv = telemetryCsv({ RACE: [{ name: "Nome do save", best }] }, "RACE");
  assert.ok(csv.includes("distancia_pct,tempo_s,velocidade_kmh"));
  assert.ok(csv.split("\r\n").length > 50);
  assert.equal(csv.includes("Nome do save"), false);
});
