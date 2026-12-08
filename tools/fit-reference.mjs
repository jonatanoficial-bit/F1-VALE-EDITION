import { writeFileSync } from "node:fs";
import { F1_GEAR_REFERENCE, F1_TRACKS } from "../data/f1-calibration-2026.mjs";
import { CIRCUITS_2026 } from "../data/game-data.mjs";
import { buildTrackModel, driveStep, initializeCar, newTiming, recordTiming } from "../race-physics.mjs";

export function flyLap(circuit, model, physics = { driveStep, initializeCar }) {
  const driver = {
    progress: -.18, compound: "MACIO", tyre: 100, damage: 0,
    paceMode: "normal", engineMode: "standard", ersMode: "balanced",
    timing: newTiming(0, false),
  };
  physics.initializeCar(driver, 7);
  driver.tyreTemp = 98;
  driver.velocity = model.sections.at(Math.floor(model.sections.length * .82)).target;
  const dt = .25, measured = [];
  const samples = model.reference?.profile.length ?? 96;
  for (let time = 0; time < 250 && driver.progress < 1; time += dt) {
    const previous = driver.progress;
    const previousSpeed = driver.velocity * 3.6;
    driver.progress += physics.driveStep(driver, model, dt,
      { performance: 1, trackTemp: 35, wetness: 0, session: "qualifying" });
    recordTiming(driver, previous, driver.progress, time, dt, false, false, model.sectors);
    if (driver.progress > previous && driver.progress >= 0) {
      const start = Math.max(0, Math.ceil(previous * samples));
      const end = Math.min(samples - 1, Math.floor(driver.progress * samples));
      for (let sample = start; sample <= end; sample++) {
        const ratio = (sample / samples - previous) / (driver.progress - previous);
        measured[sample] = previousSpeed + (driver.speed - previousSpeed) * ratio;
      }
    }
  }
  if (!driver.timing.best || measured.filter(Number.isFinite).length !== samples) {
    throw new Error(`Calibração incompleta em ${circuit.id}`);
  }
  return { ...driver.timing.best, measured };
}

function meanAbsoluteError(actual, expected) {
  return actual.reduce((total, value, index) => total + Math.abs(value - expected[index]), 0) / actual.length;
}

function fitCircuit(circuit, reference) {
  reference.gain = [1, 1, 1];
  for (let iteration = 0; iteration < 16; iteration++) {
    const result = flyLap(circuit, buildTrackModel(circuit, reference));
    reference.gain = reference.gain.map((gain, index) =>
      Math.min(1.20, Math.max(.90, gain * (result.sectors[index] / reference.fit.sectors[index]) ** .78)));
  }
  reference.gain = reference.gain.map(gain => +gain.toFixed(5));
  return flyLap(circuit, buildTrackModel(circuit, reference));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const legacyModulePath = process.argv[2];
  const legacyPhysics = legacyModulePath ? await import(new URL(`file://${legacyModulePath}/race-physics.mjs`)) : null;
  const legacyCircuits = legacyPhysics ? (await import(new URL(`file://${legacyModulePath}/data/game-data.mjs`))).CIRCUITS_2026 : [];
  const results = [];
  for (const circuit of CIRCUITS_2026) {
    const reference = F1_TRACKS[circuit.id];
    if (!reference) continue;
    const simulated = fitCircuit(circuit, reference);
    const legacyCircuit = legacyCircuits.find(item => item.id === circuit.id);
    const legacy = legacyCircuit
      ? flyLap(legacyCircuit, { ...legacyPhysics.buildTrackModel(legacyCircuit), sectors: [...reference.gates, 1] }, legacyPhysics)
      : null;
    const testSpeed = reference.comparisonSpeed;
    results.push({
      circuit: circuit.id, time: simulated.time, sectors: simulated.sectors,
      training: meanAbsoluteError(simulated.sectors, reference.fit.sectors),
      controlLapError: +(simulated.time - reference.validation.time).toFixed(3),
      controlSectors: +meanAbsoluteError(simulated.sectors, reference.validation.sectors).toFixed(3),
      controlSpeed: +meanAbsoluteError(simulated.measured, testSpeed).toFixed(2),
      legacyLapError: legacy ? +(legacy.time - reference.validation.time).toFixed(3) : null,
      legacySpeed: legacy ? +meanAbsoluteError(legacy.measured, testSpeed).toFixed(2) : null,
    });
    reference.modelValidation = { lap: simulated.time, sectors: simulated.sectors,
      speedMae: results.at(-1).controlSpeed };
  }
  writeFileSync(new URL("../data/f1-calibration-2026.mjs", import.meta.url),
    `// Aggregate profiles derived from OpenF1. See docs/CALIBRACAO-v4.4.md.\nexport const F1_GEAR_REFERENCE = ${JSON.stringify(F1_GEAR_REFERENCE)};\n\nexport const F1_TRACKS = {\n` +
    Object.entries(F1_TRACKS).map(([id, item]) => `  ${JSON.stringify(id)}: ${JSON.stringify(item)}`).join(",\n") + "\n};\n");
  console.table(results);
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(results, null, 2));
}
