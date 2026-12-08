import assert from "node:assert/strict";
import test from "node:test";
import { CIRCUITS_2026 } from "../data/game-data.mjs";
import { F1_GEAR_REFERENCE, F1_TRACKS } from "../data/f1-calibration-2026.mjs";
import { buildTrackModel, newTiming, recordTiming } from "../race-physics.mjs";
import { flyLap } from "../tools/fit-reference.mjs";

test("o calendário usa 23 traçados GPS e uma validação independente por circuito", () => {
  assert.equal(Object.keys(F1_TRACKS).length, CIRCUITS_2026.length);
  assert.equal(CIRCUITS_2026.length, 23);
  for (const circuit of CIRCUITS_2026) {
    const reference = F1_TRACKS[circuit.id];
    const track = buildTrackModel(circuit);
    assert.equal(circuit.trackPath, reference.path);
    assert.equal(circuit.trackPath.match(/[ML]/g)?.length, 160);
    assert.equal(track.sections.length, 96);
    assert.ok(track.sections.every(section => Number.isFinite(section.target) && Number.isFinite(section.pedal)));
    assert.equal(reference.comparisonSpeed.length, 96);
    assert.ok(reference.date.startsWith("2026-"));
    assert.notEqual(reference.fit.driver, reference.validation.driver);
    assert.equal(reference.fit.compound, "SOFT");
    assert.equal(reference.validation.compound, "SOFT");
    assert.equal(reference.quality.validationGps, true);
    assert.ok(reference.quality.gpsClosureM < 40);
    assert.ok(reference.modelValidation.speedMae < 31, circuit.id);
    assert.ok(track.sectors[0] < track.sectors[1] && track.sectors[1] < 1);
  }
  assert.equal(F1_TRACKS.brazil.sessionName, "Practice 3");
  assert.equal(F1_TRACKS.brazil.wetReference.compound, "INTERMEDIATE");
  assert.equal(F1_GEAR_REFERENCE.upshiftKmh.length, 8);
  assert.ok(F1_GEAR_REFERENCE.upshiftKmh.every((v,index,list)=>!index || v > list[index-1]));
});

test("volta simulada reproduz o tempo e setores da volta de ajuste em todos os circuitos", () => {
  for (const circuit of CIRCUITS_2026) {
    const track = buildTrackModel(circuit);
    const result = flyLap(circuit, track);
    const { fit, validation } = track.reference;
    assert.ok(Math.abs(result.time - fit.time) < .25, circuit.id);
    assert.ok(Math.abs(result.time - validation.time) < 1, circuit.id);
    assert.ok(result.sectors.every((sector, index) => Math.abs(sector - fit.sectors[index]) < .18), circuit.id);
  }
});

test("os gates em frações não uniformes cronometraram a chegada de cada setor", () => {
  const car = { timing: newTiming(0, true), speed: 240, tyre: 100, compound: "MACIO" };
  recordTiming(car, 0, 1, 0, 100, false, false, [.25, .60, 1]);
  assert.deepEqual(car.timing.best.sectors, [25, 35, 40]);
  assert.deepEqual(car.timing.passes.map(pass => pass.time), [25, 60, 100]);
});
