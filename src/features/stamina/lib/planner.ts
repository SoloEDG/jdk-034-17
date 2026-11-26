import type { Limb, LimbStamina, PlanCandidate, PlanRest, Route } from '../../../shared/types';
import { advance, clockOf, movePreview, restLimit, restPreview, type Clock } from './timeline';
import { bodyLimbs, round1 } from './cost';

interface State {
  clock: Clock;
  rests: PlanRest[];
}

const MAX_STATES = 3000;

/** a 全面不差于 b：余量更高、已用停留更少，才算真正占优。 */
function dominates(a: State, b: State) {
  return bodyLimbs.every(limb => a.clock.stamina[limb] >= b.clock.stamina[limb] - 1e-9) && a.clock.rest <= b.clock.rest + 1e-9;
}

function pareto(states: State[]) {
  // 先按“最低余量高、停留少”排序，保证被截断时留下的是更有希望的状态。
  const score = (state: State) => Math.min(...bodyLimbs.map(limb => state.clock.stamina[limb]));
  const sorted = [...states].sort((a, b) => score(b) - score(a) || a.clock.rest - b.clock.rest);
  const kept: State[] = [];
  for (const state of sorted) {
    if (kept.some(other => dominates(other, state))) continue;
    for (let index = kept.length - 1; index >= 0; index -= 1) if (dominates(state, kept[index])) kept.splice(index, 1);
    kept.push(state);
    if (kept.length >= MAX_STATES) break;
  }
  return kept;
}

/**
 * 在既定动作顺序内枚举所有休息位置与整秒停留时长，返回按
 * “最低肌群余量 / 总用时”互不占优的候选。休息只发生在可站稳的站位。
 * 传入当前站位时，只规划剩余路线（临时改脚后据此重新安排）。
 */
export function planRests(route: Route, from?: { clock: Clock; stance: number }): PlanCandidate[] {
  const startStance = from?.stance ?? 0;
  let states: State[] = [{ clock: from?.clock ?? clockOf(route), rests: [] }];
  for (let stance = startStance; stance <= route.beta.length; stance += 1) {
    // 每个站位最多安排一段计划休息；需要连休时可在执行时手动再休息一段。
    const expanded: State[] = states.map(state => ({ clock: state.clock, rests: state.rests }));
    if (stance < route.beta.length) {
      for (const state of states) {
        for (const limb of bodyLimbs) {
          const { limit } = restLimit(route, state.clock, limb);
          for (let seconds = 1; seconds <= limit; seconds += 1) {
            const preview = restPreview(route, state.clock, limb, seconds);
            if (preview.failure || preview.seconds < seconds) continue;
            expanded.push({ clock: advance(state.clock, preview), rests: [...state.rests, { stance, limb, seconds }] });
          }
        }
      }
    }
    const advanced: State[] = [];
    for (const state of expanded) {
      if (stance === route.beta.length) { advanced.push(state); continue; }
      const preview = movePreview(route, state.clock, route.beta[stance]);
      if (!preview || preview.failure) continue;
      advanced.push({ clock: advance(state.clock, preview), rests: state.rests });
    }
    states = pareto(advanced);
    if (!states.length) return [];
  }
  const seen = new Set<string>();
  const candidates: PlanCandidate[] = [];
  for (const state of states) {
    const rests = state.rests.filter((rest): rest is PlanRest => Boolean(rest));
    const stamina = state.clock.stamina;
    const low = bodyLimbs.reduce((best, limb) => stamina[limb] < stamina[best] ? limb : best, 'lh' as Limb);
    const totalTime = state.clock.time;
    const key = round1(stamina.lh) + '/' + round1(stamina.rh) + '/' + round1(stamina.lf) + '/' + round1(stamina.rf) + '@' + totalTime;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      id: key,
      rests,
      minLimb: low,
      minValue: round1(stamina[low]),
      finalStamina: { ...stamina } as LimbStamina,
      restSeconds: state.clock.rest,
      totalTime,
    });
  }
  // 总用时从当前站位算起，与已花费的时间无关；展示时更直观。
  const baseTime = from?.clock.time ?? 0;
  for (const candidate of candidates) candidate.totalTime -= baseTime;
  candidates.sort((a, b) => a.totalTime - b.totalTime || b.minValue - a.minValue);
  const frontier: PlanCandidate[] = [];
  let best = -Infinity;
  for (const candidate of candidates) {
    if (candidate.minValue > best + 1e-9) { frontier.push(candidate); best = candidate.minValue; }
  }
  return frontier;
}

/** 计划中的某段休息是否属于某个站位。 */

export function formatPlan(candidate: PlanCandidate) {
  if (!candidate.rests.length) return '不安排休息';
  return candidate.rests
    .map(rest => {
      const where = rest.stance === 0 ? '起步位' : '第 ' + rest.stance + ' 步后';
      return where + ' 卸下' + limbLabel(rest.limb) + ' ' + rest.seconds + ' 秒';
    })
    .join(' · ');
}

export function limbLabel(limb: Limb) {
  return { lh: '左手', rh: '右手', lf: '左脚', rf: '右脚' }[limb];
}

export function restAt(candidate: PlanCandidate, stance: number) {
  return candidate.rests.find(rest => rest.stance === stance) ?? null;
}
