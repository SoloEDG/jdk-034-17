import { computed, ref } from 'vue';
import type { Attempt, Limb, Move, PlanCandidate, PlanRest, Route, Step } from '../../../shared/types';
import { planRests, restAt } from '../../stamina/lib/planner';
import { clockOf, movePreview, replay, restLimit, restPreview, type Clock } from '../../stamina/lib/timeline';
import { bodyLimbs } from '../../stamina/lib/cost';
import { outcome } from '../lib/settle';

export interface ManualRest {
  limb: Limb;
  seconds: number;
}

export function useSequence(route: () => Route) {
  const steps = ref<Step[]>([]);
  const plan = ref<PlanCandidate | null>(null);
  const planBroken = ref(false);
  const pendingRest = ref<ManualRest | null>(null);
  const selected = ref<Limb | null>(null);
  const target = ref<string | null>(null);
  const result = ref<Attempt['result'] | null>(null);
  const betaIndex = ref(0);
  /** 已执行过计划休息的站位，避免同一站位反复照搬同一段休息。 */
  const restedStances = ref<number[]>([]);

  /** 所有数值的唯一来源：回放已执行段落，预览、执行与记录都基于同一个站位。 */
  const clock = computed<Clock>(() => steps.value.length ? replay(route(), steps.value) : clockOf(route()));
  const nextMove = computed<Move | null>(() => route().beta[betaIndex.value] ?? null);
  const betaStep = computed(() => nextMove.value ? movePreview(route(), clock.value, nextMove.value) : null);

  /** 临时改动手脚：选中肢体与岩点后预览的“非既定”动作。 */
  const manualMove = computed<Move | null>(() => selected.value && target.value ? { limb: selected.value, target: target.value } : null);
  const isBetaMove = computed(() => Boolean(manualMove.value && nextMove.value
    && manualMove.value.limb === nextMove.value.limb && manualMove.value.target === nextMove.value.target));
  const manualStep = computed(() => {
    const move = manualMove.value;
    if (!move) return null;
    return isBetaMove.value ? betaStep.value : movePreview(route(), clock.value, move);
  });
  /** 有手动选点就预览手动动作，否则预览既定下一动。 */
  const moveStep = computed(() => manualStep.value ?? betaStep.value);
  /** 只从当前位置往后规划；已走过的部分不再重排。 */
  const candidates = computed(() => planRests(route(), { clock: clock.value, stance: betaIndex.value }));

  /** 选中的计划仍生效时，本站位应执行的休息；临时改动后立即失效。 */
  const scheduled = computed<PlanRest | null>(() => {
    if (!plan.value || planBroken.value || result.value) return null;
    if (restedStances.value.includes(betaIndex.value)) return null;
    return restAt(plan.value, betaIndex.value);
  });
  /** 计划里本站位那段休息的预览，与实际执行来自同一个函数。 */
  const scheduledPreview = computed(() => scheduled.value
    ? restPreview(route(), clock.value, scheduled.value.limb, scheduled.value.seconds)
    : null);
  /** 当前位置往后已经无法在既定顺序内完攀，只能手动调整或重开。 */
  const stuck = computed(() => !result.value && Boolean(nextMove.value) && candidates.value.length === 0);
  const restOptions = computed(() => bodyLimbs.map(limb => ({ limb, ...restLimit(route(), clock.value, limb) })));
  const restStep = computed(() => pendingRest.value ? restPreview(route(), clock.value, pendingRest.value.limb, pendingRest.value.seconds) : null);
  const finished = computed(() => Boolean(result.value) || !nextMove.value);
  /** 岩壁高亮：当前手脚占用的点、预览的目标点、以及所选肢体此刻够得到的点。 */
  const holdStates = computed(() => {
    const states: Record<string, string> = {};
    for (const hold of route().holds) {
      if (Object.values(clock.value.contacts).includes(hold.id)) states[hold.id] = 'occupied';
      else if (selected.value && movePreview(route(), clock.value, { limb: selected.value, target: hold.id })?.failure === null) states[hold.id] = 'available';
      else states[hold.id] = 'idle';
    }
    const mark = target.value ?? nextMove.value?.target;
    if (mark && states[mark] !== 'occupied') states[mark] = 'target';
    return states;
  });

  function begin() {
    steps.value = [];
    plan.value = null;
    planBroken.value = false;
    pendingRest.value = null;
    selected.value = null;
    target.value = null;
    result.value = null;
    betaIndex.value = 0;
    restedStances.value = [];
  }

  /** 选中计划后，直到临时改动之前，休息都严格按计划执行。 */
  function choosePlan(candidate: PlanCandidate | null) {
    plan.value = candidate;
    planBroken.value = false;
    pendingRest.value = null;
    restedStances.value = [];
  }

  function commit(step: Step) {
    steps.value = [...steps.value, step];
    pendingRest.value = null;
    target.value = null;
    const settled = outcome(route(), steps.value);
    // 走完既定顺序却没能抓住终点，同样算一次坠落。
    const exhaustedOrder = !settled && !step.failure && betaIndex.value >= route().beta.length;
    result.value = settled ?? (exhaustedOrder ? 'fall' : null);
  }

  /** 临时改动手或脚、或跳过计划休息后，剩余休息不再自动照搬原计划。 */
  function deviate() {
    planBroken.value = true;
  }

  function chooseLimb(limb: Limb) {
    if (result.value) return;
    selected.value = selected.value === limb ? null : limb;
    target.value = null;
  }

  function chooseHold(id: string) {
    if (result.value || !selected.value) return;
    target.value = id;
    pendingRest.value = null;
  }

  function restByPlan() {
    const planned = scheduled.value;
    if (!planned || result.value) return null;
    const step = restPreview(route(), clock.value, planned.limb, planned.seconds);
    if (step.failure) return null;
    restedStances.value = [...restedStances.value, betaIndex.value];
    commit(step);
    return step;
  }

  function previewRest(limb: Limb, seconds: number) {
    if (result.value) return;
    pendingRest.value = { limb, seconds: Math.max(1, Math.floor(seconds)) };
  }

  function clearRest() {
    pendingRest.value = null;
  }

  function restManually() {
    if (!pendingRest.value || result.value) return null;
    const step = restPreview(route(), clock.value, pendingRest.value.limb, pendingRest.value.seconds);
    if (step.failure && step.seconds <= 0) return null;
    deviate();
    commit(step);
    return step;
  }

  /** 照计划走下一步：该休息就休息，否则执行既定动作。 */
  function stepPlan() {
    if (result.value) return null;
    if (scheduled.value) return restByPlan();
    return execute();
  }

  /** 执行当前预览的那一步。若与既定顺序中的下一动不同，即视为临时改动。 */
  function execute() {
    const step = moveStep.value;
    if (!step || result.value) return null;
    const manual = Boolean(manualMove.value);
    if (manual && !isBetaMove.value) deviate();
    // 跳过本该执行的计划休息，同样是临时改动。
    if (scheduled.value) deviate();
    betaIndex.value += 1;
    selected.value = null;
    target.value = null;
    commit(step);
    return step;
  }

  return {
    steps, clock, cursor: betaIndex, nextMove, betaStep, manualStep, moveStep, candidates,
    plan, planBroken, scheduled, scheduledPreview, restOptions, pendingRest, restStep, finished, result, stuck,
    selected, target, holdStates,
    begin, choosePlan, chooseLimb, chooseHold, previewRest, clearRest, restByPlan, restManually, execute, stepPlan,
  };
}

export type Sequence = ReturnType<typeof useSequence>;
