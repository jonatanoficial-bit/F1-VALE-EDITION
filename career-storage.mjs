import { migrateSave } from "./engine.mjs";

const SAVE_KEY = "f1-vale-gold-edition:career:v1";
const BACKUP_KEY = `${SAVE_KEY}:backup`;
export const MAX_SAVE_BYTES = 4 * 1024 * 1024;

function decodeCareer(raw) {
  if (typeof raw !== "string" || new Blob([raw]).size > MAX_SAVE_BYTES) {
    throw new Error("O save deve ter até 4 MiB.");
  }
  return JSON.parse(raw);
}

export function parseCareer(raw) {
  return migrateSave(decodeCareer(raw));
}

export function readCareer(storage) {
  const primary = storage.getItem(SAVE_KEY);
  const backup = storage.getItem(BACKUP_KEY);
  for (const [raw, recovered] of [[primary, false], [backup, true]]) {
    if (raw === null) continue;
    try {
      const candidate = decodeCareer(raw);
      const version = candidate?.schemaVersion;
      const year = candidate?.season;
      const career = migrateSave(candidate);
      return { career, recovered, invalid: false, migrated: version !== career.schemaVersion || year !== career.season };
    } catch {
      // A outra cópia ainda pode estar íntegra.
    }
  }
  return { career: null, recovered: false, invalid: primary !== null || backup !== null };
}

export function writeCareer(storage, career) {
  const next = { ...career, updatedAt: new Date().toISOString() };
  const raw = JSON.stringify(next);
  if (new Blob([raw]).size > MAX_SAVE_BYTES) throw new Error("O save excede 4 MiB.");

  const previous = storage.getItem(SAVE_KEY);
  let rollback = previous;
  if (previous !== null) {
    try {
      parseCareer(previous);
    } catch {
      rollback = null;
    }
  }

  if (rollback !== null) {
    try {
      storage.setItem(BACKUP_KEY, rollback);
    } catch (error) {
      if (error.name !== "QuotaExceededError") throw error;
      // A gravação primária é atômica. Pode caber mesmo quando a cópia adicional não cabe.
    }
  }
  storage.setItem(SAVE_KEY, raw);
  return next;
}
