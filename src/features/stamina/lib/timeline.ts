import type { Contacts, Limb, LimbStamina, Move, MoveStep, RestStep, Route, Step } from '../../../shared/types';
import { balance } from '../../limbs/lib/support';
import { isHand, measureReach } from '../../limbs/lib/reach';
import { holdAt } from '../../wall/lib/holds';
import { bodyLimbs, clampStamina, exhausted, initialStamina, limbMax, loadRate, moveEffort, round1, roundStamina } from './cost';

/** 时间轴上的一个站位：贴住的岩点、四块肌群余量、累计用时与累计停留。 */
export interface Clock {
  contacts: Contacts;
  stamina: LimbStamina;
  time: number;
  rest: number;
}

export function clockOf(route: Route): Clock {
  return { contacts: { ...route.start }, stamina: initialStamina(route), time: 0, rest: 0 };
}

export function heldRates(route: Route, contacts: Contacts, released?: Limb) {
  const stance = balance(route, contacts, released);
  const rates = { lh: 0, rh: 0, lf: 0, rf: 0 } as LimbStamina;
  for (const limb of bodyLimbs) {
    if (limb !== released) rates[limb] = loadRate(route, holdAt(route, contacts[limb]).kind, stance.span);
  }
  return rates;
}

function applyRest(route: Route, clock: Clock, limb: Limb, seconds: number) {
  const max = limbMax(route);
  const rates = heldRates(route, clock.contacts, limb);
  const next = { ...clock.stamina };
  for (const other of bodyLimbs) {
    next[other] = other === limb
      ? Math.min(max, clock.stamina[other] + route.restRecovery * seconds)
      : clock.stamina[other] - rates[other] * seconds;
  }
  return next;
}

/**
 * 当前站位卸下该肢体能否站稳，以及最多可停留的整秒数：
 * 受路线累计停留上限与仍承重肌群余量共同限制。
 */
export function restLimit(route: Route, clock: Clock, limb: Limb): { limit: number; support: ReturnType<typeof balance> } {
  const support = balance(route, clock.contacts, limb);
  if (support.margin < 0) return { limit: 0, support };
  const remainingDwell = Math.max(0, route.restLimit - clock.rest);
  const rates = heldRates(route, clock.contacts, limb);
  let limit = Math.floor(remainingDwell);
  for (const other of bodyLimbs) {
    if (other === limb || rates[other] <= 0) continue;
    limit = Math.min(limit, Math.floor(clock.stamina[other] / rates[other] + 1e-9));
  }
  // 恢复量到上限自然封顶；可停留时长本身由路线限时与承重肌群的余量决定。
  return { limit: Math.max(0, limit), support };
}

/**
 * 先取整余量，再以“展示用的前值”求差，保证界面上
 * 前值 + 本段变化 = 后值，且与推进结果逐位一致。
 */
function settled(before: LimbStamina, raw: LimbStamina, max: number) {
  const shown = roundStamina(before);
  const after = roundStamina(clampStamina(raw, max));
  return { before: shown, after, delta: roundStamina({ lh: after.lh - shown.lh, rh: after.rh - shown.rh, lf: after.lf - shown.lf, rf: after.rf - shown.rf }) };
}

export function restPreview(route: Route, clock: Clock, limb: Limb, seconds: number): RestStep {
  const { limit, support } = restLimit(route, clock, limb);
  const requested = Math.max(0, Math.floor(seconds));
  const granted = Math.min(requested, limit);
  const { before, after, delta } = settled(clock.stamina, applyRest(route, clock, limb, granted), limbMax(route));
  // 现成时长不足时按上限截断，不算失败；只有卸下后站不稳才判定支撑失败。
  const failure = support.margin < 0 ? 'support' : null;
  return {
    kind: 'rest', limb, requested, seconds: granted, contacts: { ...clock.contacts },
    support, staminaBefore: before, staminaAfter: after, delta,
    failure, failing: null, timeBefore: clock.time, timeAfter: clock.time + granted, limit,
    recovery: round1(delta[limb]),
  };
}

/** 既定动作顺序里的下一动。非当前动作一律不产生预览。 */
export function movePreview(route: Route, clock: Clock, move: Move): MoveStep | null {
  const target = holdAt(route, move.target);
  if (Object.values(clock.contacts).includes(target.id)) return null;
  if (isHand(move.limb) === (target.kind === 'step')) return null;
  const next = { ...clock.contacts, [move.limb]: target.id };
  const max = limbMax(route);
  const measure = measureReach(route, clock.contacts, move.limb, target.id, clock.stamina[move.limb], max);
  const support = balance(route, clock.contacts, move.limb);
  const landing = balance(route, next);
  const effort = moveEffort(measure.travel, target.kind, route.tilt, support.margin);
  const rates = heldRates(route, clock.contacts);
  const raw = { ...clock.stamina };
  for (const limb of bodyLimbs) raw[limb] = clock.stamina[limb] - (limb === move.limb ? effort : rates[limb] * route.stepSeconds);
  const { before, after, delta } = settled(clock.stamina, raw, max);
  const failure = measure.distance > measure.reach ? 'reach'
    : support.margin < 0 || landing.margin < 0 ? 'support'
      : exhausted(raw) ? 'energy' : null;
  return {
    kind: 'move', move, before: { ...clock.contacts }, next, cost: effort,
    distance: measure.distance, reach: measure.reach, support, landing,
    seconds: route.stepSeconds, limit: route.stepSeconds,
    staminaBefore: before, staminaAfter: after, delta,
    failure, failing: exhausted(raw), timeBefore: clock.time, timeAfter: clock.time + route.stepSeconds,
  };
}

/**
 * 执行一段后推进时间轴。预览、实际执行与记录回看都走同一套规则，
 * 保证记录里的恢复和实际消耗能逐段对上。
 */
export function advance(clock: Clock, step: MoveStep | RestStep): Clock {
  // 时钟只认记录里的 staminaAfter，预览、执行和回看因此不会出现逐段漂移。
  if (step.kind === 'rest') {
    if (step.seconds <= 0 || step.failure) return clock;
    return { contacts: { ...clock.contacts }, stamina: { ...step.staminaAfter }, time: step.timeAfter, rest: clock.rest + step.seconds };
  }
  if (step.failure) return clock;
  return { contacts: { ...step.next }, stamina: { ...step.staminaAfter }, time: step.timeAfter, rest: clock.rest };
}

export function replay(route: Route, steps: Step[]): Clock {
  let clock = clockOf(route);
  for (const step of steps) clock = advance(clock, step);
  return clock;
}
