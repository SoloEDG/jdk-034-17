import type { Attempt, MoveStep, Step } from '../../../shared/types';

const key = 'crux-jdk034-attempts-v2';
const legacyKey = 'crux-jdk034-attempts-v1';

function staminaShape(value: unknown) {
  const item = value as Record<string, number> | null;
  return Boolean(item) && ['lh', 'rh', 'lf', 'rf'].every(limb => Number.isFinite(item?.[limb]));
}

function stepShape(step: Step) {
  if (!step || (step.kind !== 'move' && step.kind !== 'rest')) return false;
  if (!Number.isFinite(step.seconds) || !Number.isFinite(step.timeAfter)) return false;
  if (!staminaShape(step.staminaBefore) || !staminaShape(step.staminaAfter) || !staminaShape(step.delta)) return false;
  if (!step.support || !Number.isFinite(step.support.margin)) return false;
  return step.kind === 'move'
    ? Boolean(step.move && step.before && step.next && Number.isFinite(step.cost))
    : Boolean(step.limb && step.contacts && Number.isFinite(step.recovery));
}

export function readAttempts(storage: Storage): Attempt[] {
  try {
    const raw = JSON.parse(storage.getItem(key) ?? '[]') as Attempt[];
    if (!Array.isArray(raw)) return [];
    return raw.filter(item => item && typeof item.id === 'string' && typeof item.routeId === 'string'
      && (item.result === 'success' || item.result === 'fall') && Number.isFinite(item.at)
      && Array.isArray(item.steps) && item.steps.length > 0 && item.steps.every(stepShape)).slice(0, 30);
  } catch {
    return [];
  }
}

export function saveAttempts(storage: Storage, attempts: Attempt[]) {
  try {
    storage.setItem(key, JSON.stringify(attempts));
    return true;
  } catch {
    return false;
  }
}

function zeroStamina() {
  return { lh: 0, rh: 0, lf: 0, rf: 0 };
}

/**
 * 旧版本按“总表体力”记录，缺少分肌群字段；读档时补齐成统一的分段记录，
 * 老记录仍能打开回看，只是肌群明细按零值处理。
 */
export function migrateLegacy(storage: Storage): Attempt[] {
  try {
    const raw = JSON.parse(storage.getItem(legacyKey) ?? '[]') as Array<Record<string, unknown>>;
    if (!Array.isArray(raw)) return [];
    const migrated: Attempt[] = [];
    for (const item of raw) {
      if (!item || typeof item.id !== 'string' || typeof item.routeId !== 'string') continue;
      if (item.result !== 'success' && item.result !== 'fall') continue;
      if (!Array.isArray(item.moves) || !item.moves.length) continue;
      const steps = (item.moves as Array<Record<string, any>>).filter(move => move && move.move && move.before && move.next).map<MoveStep>(move => ({
        kind: 'move',
        move: move.move,
        before: move.before,
        next: move.next,
        cost: Number(move.cost) || 0,
        distance: Number(move.distance) || 0,
        reach: Number(move.reach) || 0,
        support: move.support ?? { margin: 0, span: 0 },
        landing: move.landing ?? { margin: 0, span: 0 },
        seconds: 3,
        limit: 3,
        timeBefore: 0,
        timeAfter: 0,
        staminaBefore: zeroStamina(),
        staminaAfter: zeroStamina(),
        delta: zeroStamina(),
        failure: move.failure ?? null,
        failing: null,
      }));
      if (steps.length) migrated.push({ id: item.id, routeId: item.routeId, result: item.result, steps, at: Number(item.at) || 0 });
    }
    return migrated;
  } catch {
    return [];
  }
}
