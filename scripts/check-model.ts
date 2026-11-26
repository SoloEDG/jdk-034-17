import { routes } from '../src/features/wall/lib/routes';
import { clockOf, movePreview, restPreview, replay, advance, type Clock } from '../src/features/stamina/lib/timeline';
import { planRests, restAt } from '../src/features/stamina/lib/planner';
import type { PlanCandidate, Route, Step } from '../src/shared/types';
import { bodyLimbs, round1 } from '../src/features/stamina/lib/cost';

let failures = 0;
function check(ok: boolean, label: string, extra?: unknown) {
  if (!ok) {
    failures += 1;
    console.log('FAIL', label, extra === undefined ? '' : JSON.stringify(extra));
  }
}

/** 严格照计划执行；记录既来自预览，又是推进时钟的唯一依据。 */
function runPlan(route: Route, plan: PlanCandidate) {
  let clock: Clock = clockOf(route);
  const steps: Step[] = [];
  const previews: Step[] = [];
  for (let stance = 0; stance <= route.beta.length; stance += 1) {
    const planned = restAt(plan, stance);
    if (planned) {
      const preview = restPreview(route, clock, planned.limb, planned.seconds);
      previews.push(preview);
      check(!preview.failure, 'planned rest failed', { route: route.id, planned, failure: preview.failure });
      check(preview.seconds === planned.seconds, 'rest truncated', { planned, got: preview.seconds });
      check(JSON.stringify(preview) === JSON.stringify(restPreview(route, clock, planned.limb, planned.seconds)), 'rest preview unstable');
      steps.push(preview);
      clock = advance(clock, preview);
      check(JSON.stringify(clock.stamina) === JSON.stringify(preview.staminaAfter), 'rest storage drift', { clock: clock.stamina, record: preview.staminaAfter });
    }
    if (stance === route.beta.length) break;
    const preview = movePreview(route, clock, route.beta[stance]);
    check(Boolean(preview), 'move preview null', { route: route.id, stance });
    if (!preview) break;
    previews.push(preview);
    check(!preview.failure, 'move failed', { route: route.id, stance, failure: preview.failure });
    steps.push(preview);
    clock = advance(clock, preview);
    if (preview.failure) break;
    check(JSON.stringify(clock.stamina) === JSON.stringify(preview.staminaAfter), 'move storage drift', { clock: clock.stamina, record: preview.staminaAfter });
  }
  check(JSON.stringify(replay(route, steps)) === JSON.stringify(clock), 'replay != live clock');
  return { steps, clock, previews };
}

for (const route of routes) {
  const plans = planRests(route);
  check(plans.length > 0, 'no plans', { route: route.id });
  for (const plan of plans) {
    const run = runPlan(route, plan);
    const values = bodyLimbs.map(limb => run.clock.stamina[limb]);
    check(round1(Math.min(...values)) === plan.minValue, 'plan min mismatch', { route: route.id, plan: plan.minValue, got: Math.min(...values) });
    check(run.clock.time === plan.totalTime, 'plan time mismatch', { plan: plan.totalTime, got: run.clock.time });
    check(run.clock.rest === plan.restSeconds, 'plan rest mismatch', { plan: plan.restSeconds, got: run.clock.rest });
    check(run.steps.length === run.previews.length, 'record/preview count mismatch');
    check(run.clock.rest <= route.restLimit, 'rest over limit', { route: route.id, rest: run.clock.rest, limit: route.restLimit });
  }
  // 互不占优：不存在“余量更高且用时不多”的另一条
  for (const a of plans) {
    for (const b of plans) {
      if (a === b) continue;
      check(!(b.minValue >= a.minValue && b.totalTime <= a.totalTime), 'dominated candidate kept', { a: a.id, b: b.id });
    }
  }
}

// 记录里每段的“前值 + 变化 = 后值”，且首尾相接
for (const route of routes) {
  for (const plan of planRests(route)) {
    const run = runPlan(route, plan);
    let previous = clockOf(route).stamina;
    for (const [index, step] of run.steps.entries()) {
      check(JSON.stringify(step.staminaBefore) === JSON.stringify(previous), 'segment chain broken', { route: route.id, index });
      for (const limb of bodyLimbs) {
        check(round1(step.staminaBefore[limb] + step.delta[limb]) === round1(step.staminaAfter[limb]), 'delta does not add up', { route: route.id, index, limb, step: { before: step.staminaBefore[limb], delta: step.delta[limb], after: step.staminaAfter[limb] } });
      }
      previous = step.staminaAfter;
    }
  }
}

// 临时改脚后，剩余休息不再照搬
for (const route of routes) {
  const plans = planRests(route);
  const plan = plans.find(candidate => candidate.rests.filter(rest => rest.stance >= 1).length >= 2);
  check(Boolean(plan), 'need plan with two later rests', { route: route.id });
  if (!plan) continue;
  const later = plan.rests.filter(rest => rest.stance >= 1);
  const firstRest = later[0];
  const secondRest = later[1];
  let clock = clockOf(route);
  const steps: Step[] = [];
  for (let stance = 0; stance <= firstRest.stance; stance += 1) {
    const planned = restAt(plan, stance);
    if (planned) { const rest = restPreview(route, clock, planned.limb, planned.seconds); steps.push(rest); clock = advance(clock, rest); }
    if (stance === firstRest.stance) break;
    const move = movePreview(route, clock, route.beta[stance]);
    if (!move) break;
    steps.push(move);
    clock = advance(clock, move);
  }
  // 临时改脚：跳过 secondRest 计划休息，直接做下一动
  const skip = movePreview(route, clock, route.beta[secondRest.stance - 1]);
  check(Boolean(skip), 'deviation move preview', { route: route.id });
  if (!skip) continue;
  const beforeSkip = clock;
  steps.push(skip);
  clock = advance(clock, skip);
  const wouldBe = restPreview(route, beforeSkip, secondRest.limb, secondRest.seconds);
  check(wouldBe.seconds > 0, 'planned rest valid', { route: route.id, limit: wouldBe.limit });
  check(!wouldBe.failure, 'planned rest has no failure', { route: route.id, failure: wouldBe.failure });
  check(bodyLimbs.some(limb => wouldBe.staminaAfter[limb] !== clock.stamina[limb]), 'deviation must change downstream stamina', { route: route.id, after: clock.stamina, wouldBe: wouldBe.staminaAfter });
}

if (failures) {
  console.log('FAILURES', failures);
  throw new Error('model check failed: ' + failures);
}
console.log('all consistency checks passed');
