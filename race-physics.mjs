import { F1_GEAR_REFERENCE, F1_TRACKS } from "./data/f1-calibration-2026.mjs";

// Perfis legados para circuitos sem referência compatível.
const TRACK_KM = {
  australia: 5.278, china: 5.451, japan: 5.807, miami: 5.412, canada: 4.361,
  monaco: 3.337, barcelona: 4.657, austria: 4.318, "great-britain": 5.891,
  belgium: 7.004, hungary: 4.381, netherlands: 4.259, italy: 5.793,
  madrid: 5.416, azerbaijan: 6.003, malaysia: 5.543, singapore: 4.940,
  "united-states": 5.513, mexico: 4.304, brazil: 4.309, "las-vegas": 6.201,
  qatar: 5.419, "abu-dhabi": 5.281,
};
const PROFILES = {
  balanced: [1.35, .83, 1.02, 1.3, .86, 1.03, 1.2, .74, 1.29, 1.09, .83, 1.21],
  technical: [1.35, .71, .87, 1.17, .83, .76, 1.11, .91, 1.26, .84, .69, 1.14],
  power: [1.38, .65, 1.33, 1.39, .8, 1.22, 1.38, .72, 1.38, 1.28, .82, 1.35],
};
export const COMPOUNDS = {
  MACIO: { wear: 1.28, grip: 1.022, water: 0, window: 98, cold: 69 },
  MÉDIO: { wear: 1, grip: 1, water: 0, window: 94, cold: 68 },
  DURO: { wear: .76, grip: .988, water: 0, window: 90, cold: 67 },
  INTERMEDIÁRIO: { wear: 1.05, grip: .844, water: 38, window: 82, cold: 62 },
  CHUVA: { wear: .86, grip: .775, water: 80, window: 72, cold: 58 },
};
export const ERS_CAPACITY = 4;
const GEAR_LIMITS = F1_GEAR_REFERENCE.upshiftKmh;
const DEFAULT_GATES = [1 / 3, 2 / 3, 1];
const limit = (value, low, high) => Math.min(high, Math.max(low, value));
const fraction = value => value - Math.floor(value);
const rounded = (value, places = 1) => Number(value.toFixed(places));

export function buildTrackModel(circuit, reference = F1_TRACKS[circuit.id]) {
  const metres = reference?.metres ?? (TRACK_KM[circuit.id] || 5) * 1000;
  const fuelPerLap = metres / 1000 * (.275 + circuit.power * .00037);
  if (reference) {
    const { profile, gates, gain } = reference;
    const averageSpeed = metres / reference.fit.time * 3.6;
    const sections = profile.map((speed, index) => {
      const progress = index / profile.length;
      const sector = progress < gates[0] ? 0 : progress < gates[1] ? 1 : 2;
      return {
        target: speed / 3.6 * gain[sector],
        pedal: reference.pedal[index] / 100,
        straight: speed > averageSpeed * 1.10,
        load: speed < averageSpeed * .82 ? 1.24 : .89,
      };
    });
    return { metres, sectionMetres: metres / sections.length, fuelPerLap,
      sectors: [...gates, 1], sections, reference };
  }
  const profile = PROFILES[circuit.aero > 84 && circuit.power < 70 ? "technical" : circuit.power > 84 ? "power" : "balanced"];
  const averageMetresPerSecond = metres / circuit.lapSeconds;
  const harmonic = profile.reduce((sum, factor) => sum + 1 / factor, 0) / profile.length;
  const sections = profile.map(factor => ({
    target: limit(averageMetresPerSecond * harmonic * factor, 20, 96),
    straight: factor >= 1.2,
    load: factor <= .92 ? 1.2 : .84,
  }));
  return { metres, sectionMetres: metres / sections.length, fuelPerLap,
    sectors: DEFAULT_GATES, sections, reference: null };
}

export function stintFuel(model, laps) {
  return rounded(model.fuelPerLap * laps * 1.1 + .9);
}

export function initializeCar(car, fuelKg) {
  Object.assign(car, {
    speed: 0, velocity: 0, gear: 1, rpm: 0, throttle: 0, brake: 0, brakeTemp: 300,
    fuelKg, ersMJ: ERS_CAPACITY, aeroOpen: false, electricalPowerKW: 0, tyreAge: 0,
    tyreTemp: COMPOUNDS[car.compound].cold, engineTemp: 88,
  });
}

export function sampleTyreGrip(tyre, temperature, health, wetness) {
  const waterPenalty = tyre.water === 0
    ? Math.min(.46, wetness * .0056)
    : Math.min(.25, Math.abs(wetness - tyre.water) * .0024);
  const thermalPenalty = Math.min(.13, Math.abs(tyre.window - temperature) * .0017);
  const wearPenalty = Math.max(0, 82 - health) * .0012 + Math.max(0, 28 - health) * .0025;
  return tyre.grip * (1 - waterPenalty - thermalPenalty - wearPenalty) + (tyre.water ? Math.min(.23, wetness * .0038) : 0);
}

export function driveStep(car, model, dt, {
  performance, trackTemp, wetness, neutral = "GREEN", gapSeconds = Infinity,
  session = "race", maxProgress = Infinity, reliability = 70,
}) {
  const sections = model.sections;
  const sectionProgress = fraction(car.progress) * sections.length;
  const index = Math.min(sections.length - 1, Math.floor(sectionProgress));
  const section = sections[index];
  const tyre = COMPOUNDS[car.compound] || COMPOUNDS.MÉDIO;
  const grip = sampleTyreGrip(tyre, car.tyreTemp, car.tyre, wetness);
  const attack = car.paceMode === "attack", conserve = car.paceMode === "conserve";
  const aggressiveEngine = car.engineMode === "push", conserveEngine = car.engineMode === "conserve";
  const restricted = ["RED", "SC", "VSC", "YELLOW"].includes(neutral);
  const paceFactor = attack ? 1.026 : conserve ? .974 : 1;
  const powerFactor = aggressiveEngine ? 1.017 : conserveEngine ? .981 : 1;
  const fuelFactor = 1 - Math.min(.053, car.fuelKg * .00047);
  const damageFactor = 1 - car.damage * .0026;
  const aeroOpen = section.straight && !restricted && wetness < 23;
  const deploying = aeroOpen && car.ersMJ > .01 &&
    (car.ersMode === "deploy" || (car.ersMode === "balanced" && gapSeconds < 1.15));
  const spentMJ = deploying ? Math.min(car.ersMJ, (car.ersMode === "deploy" ? .25 : .13) * dt) : 0;
  const coefficient = performance * paceFactor * powerFactor * fuelFactor * damageFactor;
  const desired = segment => segment.target * coefficient *
    (segment.straight ? .84 + .16 * grip : grip) *
    (segment.straight ? model.reference ? (aeroOpen ? 1 : .966) : (aeroOpen ? 1.032 : 1) : 1);
  const nextSection = sections[(index + 1) % sections.length];
  const metresUntilNext = model.sectionMetres * (index + 1 - fraction(car.progress) * sections.length);
  const brakingCap = Math.sqrt(desired(nextSection) ** 2 + 2 * Math.max(7, 15 * grip) * metresUntilNext);
  const speedCap = neutral === "SC" ? 42 : neutral === "VSC" ? 58 : neutral === "YELLOW" ? 61 : 103;
  const trafficFactor = gapSeconds < .55 && !section.straight ? .978 : 1;
  const profileSpeed = model.reference
    ? desired(section) + (desired(nextSection) - desired(section)) * (sectionProgress - index)
    : Math.min(desired(section), brakingCap);
  const target = Math.min(speedCap, profileSpeed * trafficFactor * (spentMJ ? 1.027 : 1));
  const maxAcceleration = model.reference ? Math.max(2.1, 18 - car.velocity * .16) : 12 - car.velocity * .082;
  const brakingForce = model.reference ? 40 : 19;
  const acceleration = limit((target - car.velocity) / dt, -brakingForce * grip, maxAcceleration * powerFactor);
  let velocity = Math.max(0, car.velocity + acceleration * dt);
  const proposed = (car.velocity + velocity) / 2 * dt;
  const metres = limit(proposed, 0, Math.max(0, (maxProgress - car.progress) * model.metres));
  if (metres < proposed) velocity = Math.min(velocity, metres / dt);
  const brake = limit(-acceleration / (brakingForce * .82), 0, 1);
  const pedalCommand = model.reference && !restricted
    ? section.pedal * .82 + Math.max(0, acceleration) / maxAcceleration * .18
    : .55 + acceleration / 13 + (section.straight ? .14 : 0);
  const throttle = brake > .03 ? 0 : limit(pedalCommand, 0, 1);
  const recoveredMJ = brake * (car.ersMode === "harvest" ? .24 : .17) * dt;
  const oldEnergy = car.ersMJ;
  car.ersMJ = limit(oldEnergy - spentMJ + recoveredMJ, 0, ERS_CAPACITY);
  car.electricalPowerKW = Math.round((oldEnergy - car.ersMJ) / dt * 1000);
  const consumption = (metres / model.metres) * model.fuelPerLap *
    (aggressiveEngine ? 1.07 : conserveEngine ? .93 : 1) * (restricted ? .76 : 1) *
    (session === "qualifying" ? 1.07 : 1) * (.92 + throttle * .14);
  car.fuelKg = Math.max(0, car.fuelKg - consumption);
  const thermalLoad = limit((throttle * .5 + brake * .45 + section.load * .32) * (attack ? 1.2 : conserve ? .85 : 1), 0, 1.5);
  const tyreTarget = tyre.window - 12 + thermalLoad * 21 + (trackTemp - 35) * .32 - wetness * .14;
  car.tyreTemp = limit(car.tyreTemp + (tyreTarget - car.tyreTemp) * Math.min(.045 * dt, 1), 45, 145);
  const thermalWear = 1 + Math.max(0, car.tyreTemp - tyre.window - 10) * .018 + (tyre.water && wetness < 12 ? .35 : 0);
  car.tyre = limit(car.tyre - metres / model.metres * 4.6 * tyre.wear * section.load * thermalWear * (attack ? 1.23 : conserve ? .78 : 1), 0, 100);
  car.tyreAge += metres / model.metres;
  const engineTarget = (aggressiveEngine ? 118 : conserveEngine ? 92 : 101) + (trackTemp - 35) * .42 + (gapSeconds < .7 ? 5 : 0);
  car.engineTemp += (engineTarget - car.engineTemp) * Math.min(.035 * dt, 1);
  if (car.engineTemp > 114 + reliability / 15) car.damage = Math.min(100, car.damage + .08 * dt);
  car.brakeTemp = limit(car.brakeTemp + (190 + brake * 570 + thermalLoad * 145 - car.brakeTemp) * Math.min(.12 * dt, 1), 180, 1050);
  car.velocity = velocity;
  car.speed = velocity * 3.6;
  const nextGear = GEAR_LIMITS.findIndex(speed => car.speed <= speed) + 1 || 8;
  if (nextGear >= car.gear || car.speed < GEAR_LIMITS[nextGear - 1] - 3) car.gear = nextGear;
  car.rpm = Math.round(limit(car.speed * F1_GEAR_REFERENCE.rpmPerKmh[car.gear - 1], 4600, 13100));
  car.throttle = Math.round(throttle * 100);
  car.brake = Math.round(brake * 100);
  car.aeroOpen = aeroOpen;
  return metres / model.metres;
}

export function newTiming(start = 0, valid = false) {
  return { start, splitAt: start, sectors: [], passes: [], samples: [], peak: 0, best: null, last: null, valid };
}

function timingGateAt(progress, gates) {
  const lap = Math.floor(progress);
  const offset = progress - lap;
  return lap * 3 + (offset >= gates[0] ? 1 : 0) + (offset >= gates[1] ? 1 : 0);
}

export function recordTiming(car, from, to, start, dt, captureTrace, lostTime = false, gates = DEFAULT_GATES) {
  const timing = car.timing;
  if (lostTime) timing.valid = false;
  if (to <= from) return;
  timing.peak = Math.max(timing.peak, car.speed);
  const nextSample = Math.floor((to - Math.floor(from)) * 60);
  if (captureTrace && nextSample > timing.samples.length) {
    timing.samples.push([rounded(Math.min(.999, to - Math.floor(from)) * 1000, 0), rounded(car.speed, 0), car.throttle, car.brake, rounded(start + dt - timing.start, 3), car.gear, car.rpm]);
  }
  const lastGate = timingGateAt(to, gates);
  for (let gate = timingGateAt(from, gates) + 1; gate <= lastGate; gate++) {
    const cut = gates[((gate - 1) % 3 + 3) % 3];
    const distance = Math.floor((gate - 1) / 3) + cut;
    const gateTime = start + dt * (distance - from) / (to - from);
    timing.passes.push({ gate, time: gateTime });
    if (timing.passes.length > 9) timing.passes.shift();
    timing.sectors.push(rounded(gateTime - timing.splitAt, 3));
    timing.splitAt = gateTime;
    if (gate % 3 !== 0) continue;
    const lap = {
      number: gate / 3,
      time: rounded(gateTime - timing.start, 3),
      sectors: timing.sectors,
      speedTrap: rounded(timing.peak, 0),
      tyre: car.compound,
      valid: gate > 0 && timing.valid && timing.sectors.length === 3,
      trace: timing.samples,
    };
    timing.last = lap;
    if (lap.valid && (!timing.best || lap.time < timing.best.time)) timing.best = lap;
    Object.assign(timing, { start: gateTime, sectors: [], samples: [], peak: 0, valid: !lostTime });
  }
}

export function intervalAtGate(driver, reference) {
  if (!reference || reference === driver) return 0;
  const pass = driver.timing.passes.at(-1);
  if (!pass) return null;
  const referencePass = reference.timing.passes.find(item => item.gate === pass.gate);
  return referencePass ? Math.max(0, pass.time - referencePass.time) : null;
}

export function deltaAtDistance(driver, elapsed) {
  if (!driver.timing.valid || !driver.timing.best) return null;
  const distance = fraction(driver.progress) * 1000;
  const trace = driver.timing.best.trace;
  const index = trace.findIndex(sample => sample[0] >= distance);
  if (index < 1) return null;
  const [left, right] = [trace[index - 1], trace[index]];
  if (right[0] === left[0] || !Number.isFinite(left[4]) || !Number.isFinite(right[4])) return null;
  const reference = left[4] + (right[4] - left[4]) * (distance - left[0]) / (right[0] - left[0]);
  return elapsed - driver.timing.start - reference;
}

export function classifyFinish(drivers) {
  return [...drivers].sort((a, b) => Number(Boolean(a.retired)) - Number(Boolean(b.retired)) ||
    Math.floor(b.progress) - Math.floor(a.progress) ||
    (a.finishTime ?? Infinity) + a.penalty - ((b.finishTime ?? Infinity) + b.penalty) ||
    b.progress - a.progress);
}
