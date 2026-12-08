import { CIRCUITS_2026, RULESET, TEAMS } from "./data/game-data.mjs";

export function contractStartSeason(state) {
  return state.season + Number(Boolean(state.seasonSummary?.completed));
}

export function startingContract(state, years) {
  return { years, contractUntil: contractStartSeason(state) + years - 1, renewal: null };
}

export function contractExpires(state, person) {
  return person.contractUntil <= state.season && !person.renewal;
}

export function expiringContracts(state) {
  return [...state.team.drivers, ...state.team.staff, ...state.sponsorContracts]
    .filter(person => contractExpires(state, person));
}

export function negotiateExtension(state, person, years, terms) {
  const begins = Math.max(contractStartSeason(state), state.season + 1, person.contractUntil + 1);
  return { begins, until: begins + years - 1, ...terms };
}

export function normalizeContract(person, season) {
  const initialYears = Number.isInteger(person.years) && person.years > 0 ? person.years : 1;
  if (!Number.isSafeInteger(person.contractUntil) || person.contractUntil < RULESET.season) {
    Object.assign(person, { years: initialYears, contractUntil: season + initialYears - 1, renewal: null });
  }
  const renewal = person.renewal;
  const validTerms = renewal && (Object.hasOwn(person, "annualValue")
    ? Number.isSafeInteger(renewal.annualValue) && renewal.annualValue >= 1_000_000 &&
      Number.isFinite(renewal.activation) && renewal.activation >= 0 && renewal.activation <= 100
    : Number.isSafeInteger(renewal.salary) && renewal.salary > 0);
  if (!validTerms || !Number.isSafeInteger(renewal.begins) || !Number.isSafeInteger(renewal.until) ||
      renewal.begins !== person.contractUntil + 1 || renewal.until < renewal.begins ||
      renewal.until - renewal.begins > 3) person.renewal = null;
}

export function rollContract(person, season) {
  if (person.contractUntil >= season) {
    return { ...person, years: person.contractUntil - season + 1 };
  }
  if (person.renewal?.begins !== season) return null;
  const { begins, until, ...terms } = person.renewal;
  return { ...person, ...terms, contractUntil: until, years: until - season + 1, renewal: null };
}

const OBJECTIVES = {
  setup: { title: "Confirme o acerto", description: "Salve o acerto do carro antes da etapa.", page: "car", action: "Abrir acerto", reward: 250_000 },
  development: { title: "Prepare a fábrica", description: "Chegue ao GP com um projeto ativo ou concluído desde a última etapa.", page: "engineering", action: "Ver projetos", reward: 400_000 },
  finance: { title: "Preserve o caixa", description: "Chegue ao GP com a reserva indicada pelo conselho.", page: "finances", action: "Ver orçamento", reward: 300_000 },
  contracts: { title: "Garanta continuidade", description: "Acerte uma renovação antes do GP.", page: "contracts", action: "Ver contratos", reward: 350_000 },
};

export function prepareObjective(state) {
  const round = state.technical.weekend.round;
  const choices = ["setup", "development", "finance"];
  const type = round % 5 === 3 && expiringContracts(state).length
    ? "contracts" : choices[(round + (round > 0 ? state.season - RULESET.season : 0)) % choices.length];
  state.gpObjective = {
    season: state.season, round, type, status: "open", submitted: false,
    startingProjects: state.technical.completedProjects.length,
    reserve: Math.max(0, Math.floor((state.cash - 3_000_000) / 500_000) * 500_000),
  };
  return state.gpObjective;
}

export function activeObjective(state) {
  const goal = state.gpObjective;
  if (!goal || !Object.hasOwn(OBJECTIVES, goal.type) || goal.season !== state.season ||
      goal.round !== state.technical.weekend.round) return null;
  const achieved = goal.status === "earned" || (goal.status === "open" && (
    goal.type === "finance" ? state.cash >= goal.reserve :
      goal.type === "development" ? state.technical.projects.length > 0 ||
        state.technical.completedProjects.length > goal.startingProjects : goal.submitted
  ));
  return { ...OBJECTIVES[goal.type], ...goal, achieved };
}

export function markPreparation(state, type) {
  if (state.gpObjective?.status === "open" && state.gpObjective.type === type) state.gpObjective.submitted = true;
}

export function settlePreparation(state) {
  const active = activeObjective(state);
  if (!active || active.status !== "open") return;
  state.gpObjective.status = active.achieved ? "earned" : "missed";
  if (!active.achieved) return;
  state.cash += active.reward;
  state.boardConfidence = Math.min(100, state.boardConfidence + 1);
  state.financialLog.push({ week: state.week, season: state.season, category: `Meta: ${active.title}`, amount: active.reward, includedInCap: false });
}

export function seasonFunding(position) {
  return 27_000_000 + Math.max(0, Object.keys(TEAMS).length - position) * 1_200_000;
}

export function sponsorClosingBalance(state) {
  return state.sponsorContracts.filter(item => (item.effectiveSeason ?? state.season) <= state.season)
    .reduce((total, item) => total + Math.max(0, item.annualValue - item.paymentsReceived), 0);
}

export const LAST_PAYMENT_WEEK = CIRCUITS_2026.length;
