import { DRIVERS_2026, RULESET, TEAMS } from "./data/game-data.mjs";
import { normalizeContract, rollContract } from "./career-cycle.mjs";

// Age on the 2026 opening weekend. Later careers age at each season change.
const START_AGES = [19, 28, 41, 28, 26, 24, 28, 21, 24, 18, 30, 22,
  20, 29, 21, 38, 31, 29, 44, 27, 36, 36, 25];
const ageById = Object.fromEntries(DRIVERS_2026.map((driver, index) => [driver.id, START_AGES[index]]));
const FIRST_NAMES = ["Alex", "Aline", "Amir", "Ana", "Clara", "Davi", "Emil", "Eva", "Hana",
  "Iara", "Ivo", "Jules", "Kai", "Lea", "Maya", "Noah", "Ravi", "Theo"];
const LAST_NAMES = ["Alves", "Barros", "Bennett", "Choi", "Costa", "Duarte", "Frank", "Haddad", "Ishii",
  "Keller", "Lima", "Marin", "Mendes", "Moreau", "Novak", "Okoro", "Rossi", "Silva", "Vega", "Yamada"];
const limit = (value, low, high) => Math.max(low, Math.min(high, value));

export const teamKey = team => team.id.replace("team-2026-", "");

function junior(year, index, draw) {
  const seed = `rookie:${year}:${index}`;
  const firstName = FIRST_NAMES[Math.floor(draw(`${seed}:first`) * FIRST_NAMES.length)];
  const lastName = LAST_NAMES[Math.floor(draw(`${seed}:last`) * LAST_NAMES.length)];
  const rating = 61 + Math.floor(draw(`${seed}:rating`) * 14);
  return { id: `junior-${year}-${index}`, name: `${firstName} ${lastName}`, official: false,
    age: 18 + Math.floor(draw(`${seed}:age`) * 4), rating, overall: rating,
    potential: Math.min(94, rating + 8 + Math.floor(draw(`${seed}:potential`) * 11)),
    salary: (rating - 54) * 85_000, interest: 78 };
}

export function normalizeDriver(driver, season) {
  if (!Number.isInteger(driver.age) || driver.age < 18 || driver.age > 49) {
    driver.age = limit((ageById[driver.id] ?? 21) + (season - RULESET.season), 18, 46);
  }
  driver.potential = Number.isFinite(driver.potential) ? driver.potential : Math.min(96, driver.rating + 6);
}

export function createPaddock(team, season) {
  const player = teamKey(team);
  const used = new Set(team.drivers.map(item => item.id));
  const replacements = TEAMS[player].drivers.filter(item => !used.has(item.id));
  const rivals = {};
  for (const [key, stock] of Object.entries(TEAMS)) {
    if (key === player) continue;
    const drivers = stock.drivers.map((original, index) => {
      const driver = { ...(used.has(original.id) ? replacements.shift() : original) };
      normalizeDriver(driver, season);
      driver.contractUntil = season + ((index + Object.keys(rivals).length) % 3);
      driver.renewal = null;
      return driver;
    });
    rivals[key] = { overall: stock.overall, drivers };
  }
  return { rivals };
}

export function hydratePaddock(state) {
  const player = teamKey(state.team);
  const rivals = state.paddock?.rivals;
  const ids = new Set(state.team.drivers.map(driver => driver.id));
  const valid = rivals && Object.keys(TEAMS).filter(key => key !== player).every(key => {
    const rival = rivals[key];
    if (!Array.isArray(rival?.drivers) || rival.drivers.length !== 2 || !Number.isFinite(rival.overall)) return false;
    for (const driver of rival.drivers) {
      if (!driver || typeof driver.id !== "string" || typeof driver.name !== "string" ||
          !Number.isSafeInteger(driver.contractUntil) || !Number.isFinite(driver.rating) || ids.has(driver.id)) return false;
      ids.add(driver.id);
    }
    return true;
  }) && Object.keys(rivals).length === Object.keys(TEAMS).length - 1;
  if (!valid) state.paddock = createPaddock(state.team, state.season);
  for (const person of [...state.team.drivers, ...state.driverMarket]) normalizeDriver(person, state.season);
}

export function gridLineup(state) {
  const player = teamKey(state.team);
  const rivals = state.paddock?.rivals ?? createPaddock(state.team, state.season).rivals;
  return Object.keys(TEAMS).flatMap(key => {
    const drivers = key === player ? state.team.drivers : rivals[key].drivers;
    return drivers.map(driver => ({ ...driver, teamId: key, overall: driver.rating }));
  });
}

export function emptyChampionship(state) {
  return {
    drivers: Object.fromEntries(gridLineup(state).map(driver => [driver.id,
      { driverId: driver.id, name: driver.name, teamId: driver.teamId, points: 0, wins: 0, sprintWins: 0 }])),
    constructors: Object.fromEntries(Object.entries(TEAMS)
      .map(([teamId, item]) => [teamId, { teamId, name: item.name, points: 0, wins: 0, sprintWins: 0 }])),
    rounds: [],
  };
}

function fromMarket(driver, seat, year, years) {
  return { ...driver, role: `Piloto ${seat + 1}`, years, contractUntil: year + years - 1,
    renewal: null, pace: driver.rating, morale: 68, feedback: driver.rating - 3,
    consistency: driver.rating - 2, marketing: driver.marketing ?? 65 };
}

function ageDriver(driver, points, year, draw) {
  const age = driver.age + 1;
  const form = draw(`${year}:${driver.id}:form`);
  const development = age <= 25 && driver.rating < driver.potential
    ? Math.min(driver.potential - driver.rating, 1 + Number(points > 12) + Number(form > .74))
    : age >= 36 ? -1 - Number(age >= 41) - Number(form < .24) : Number(form > .88) - Number(form < .13);
  const rating = limit(driver.rating + development, 53, 98);
  return { ...driver, age, rating, overall: rating, pace: rating };
}

export function rollPaddock(state, year, constructorOrder, newRules, random) {
  const player = teamKey(state.team);
  const draw = key => random(`${state.saveId}:${year}:${key}`);
  const standings = state.championship.drivers;
  const used = new Set();
  const free = new Map();
  const retired = [];
  const departures = [];
  const moves = [];
  let rookieIndex = 0;

  const createJunior = () => {
    const rookie = junior(year, rookieIndex++, draw);
    free.set(rookie.id, rookie);
    return rookie;
  };
  const retire = (driver, outgoing) => {
    if (outgoing) retired.push(driver.name);
    used.add(driver.id);
  };
  for (const candidate of state.driverMarket) {
    const aged = ageDriver(candidate, 0, year, draw);
    if (aged.age < 43) free.set(aged.id, aged);
  }
  for (let index = 0; index < 4; index++) createJunior();

  const seats = new Map();
  for (const key of Object.keys(TEAMS)) {
    const owned = key === player;
    const lineup = owned ? state.team.drivers : state.paddock.rivals[key].drivers;
    seats.set(key, lineup.map((old, seat) => {
      const points = standings[old.id]?.points ?? 0;
      const driver = ageDriver(old, points, year, draw);
      free.delete(driver.id);
      const retained = rollContract(driver, year);
      if (driver.age >= 46 || (driver.age >= 39 && !retained && draw(`retire:${driver.id}`) < .38)) {
        retire(driver, true);
        if (owned) departures.push(driver.name);
        return null;
      }
      if (retained) {
        used.add(retained.id);
        return retained;
      }
      if (!owned && (points > 45 || draw(`renew:${key}:${seat}`) < .44)) {
        used.add(driver.id);
        return fromMarket(driver, seat, year, driver.age < 31 ? 2 : 1);
      }
      if (owned) departures.push(driver.name);
      free.set(driver.id, { ...driver, interest: 67, renewal: null, fromTeam: key });
      return null;
    }));
  }

  const order = Object.keys(TEAMS).sort((a,b) =>
    (constructorOrder.indexOf(a) + 1 || 11) - (constructorOrder.indexOf(b) + 1 || 11));
  const arrivals = [];
  for (const key of order) {
    const lineup = seats.get(key);
    for (const [seat, driver] of lineup.entries()) {
      if (driver) continue;
      const available = [...free.values()].filter(item => !used.has(item.id) && item.fromTeam !== key);
      const appeal = item => item.rating + item.potential * .12 - Math.max(0,item.age - 31) * .4 +
        draw(`offer:${item.id}:${key}`) * 4;
      const signing = available.sort((a,b)=>appeal(b)-appeal(a))[0] ?? createJunior();
      const { fromTeam, ...person } = signing;
      lineup[seat] = fromMarket(person, seat, year, key === player ? 1 : 2);
      used.add(person.id);
      free.delete(person.id);
      moves.push({ name: person.name, from: fromTeam ?? null, to: key });
      if (key === player) arrivals.push(person.name);
    }
  }

  state.team.drivers = seats.get(player);
  const oldStaff = state.team.staff;
  state.team.staff = oldStaff.flatMap(person => {
    const retained = rollContract(person, year);
    if (retained) return [retained];
    departures.push(person.name);
    if (!state.staffMarket.some(item=>item.id===person.id)) {
      const { renewal, contractUntil, ...candidate } = person;
      state.staffMarket.push({ ...candidate, interest: 62 });
    }
    return [];
  });
  state.driverMarket = [...free.values()].filter(driver => !used.has(driver.id))
    .sort((a,b)=>b.potential-a.potential).slice(0, 16);

  for (const [key, team] of Object.entries(state.paddock.rivals)) {
    const position = order.indexOf(key) + 1;
    const development = (position - 6) * .36 + (draw(`factory:${key}`) - .43) * 5;
    const convergence = (74 - team.overall) * (newRules ? .29 : .067);
    team.overall = Math.round(limit((team.overall + convergence + development), 58, 97) * 10) / 10;
    team.drivers = seats.get(key);
  }
  return { departures, arrivals, retired, moves };
}

export function exchangeTeams(state, incoming, outgoingRating) {
  const oldKey = teamKey(state.team);
  const newKey = teamKey(incoming);
  const destination = state.paddock.rivals[newKey];
  state.paddock.rivals[oldKey] = { overall: outgoingRating, drivers: state.team.drivers };
  delete state.paddock.rivals[newKey];
  incoming.drivers = destination.drivers;
  incoming.overall = destination.overall;
  for (const person of incoming.staff) normalizeContract(person, state.season);
}

export function regulationChanges(year) {
  return year > RULESET.season && (year - RULESET.season) % 4 === 0;
}
