import { computed, ref, watch } from 'vue';
import type { Limb, PlanCandidate } from '../shared/types';
import { routeById, routes } from '../features/wall';
import { balance } from '../features/limbs';
import { useSequence } from '../features/actions/model/useSequence';
import { useRecords } from '../features/records';
import { useWall } from '../features/wall/model/useWall';

export function useChallenge() {
  const wall = useWall();
  const sequence = useSequence(() => wall.route.value);
  const records = useRecords();
  const currentRoute = ref(wall.routeId.value);
  const shownRoute = computed(() => routeById(records.active.value?.routeId ?? wall.routeId.value));
  const shownClock = computed(() => sequence.clock.value);
  const shownBalance = computed(() => balance(shownRoute.value, shownClock.value.contacts));
  const lowLimb = computed(() => sequence.clock.value.stamina);

  // 只有“切换到另一条路线”才重开；重复点选当前路线不应清空进行中的挑战。
  watch(() => wall.routeId.value, next => {
    if (next === currentRoute.value) return;
    currentRoute.value = next;
    records.close();
    sequence.begin();
  });

  function start(id: string) {
    records.close();
    if (id === wall.routeId.value) sequence.begin();
    else wall.choose(id);
  }
  function choosePlan(candidate: PlanCandidate | null) {
    if (sequence.finished.value) return;
    sequence.choosePlan(candidate);
  }
  function chooseRest(limb: Limb, seconds: number) {
    if (sequence.finished.value) return;
    sequence.previewRest(limb, seconds);
  }
  function chooseLimb(limb: Limb) {
    sequence.chooseLimb(limb);
  }
  function chooseHold(id: string) {
    sequence.chooseHold(id);
  }
  function execute() {
    const step = sequence.execute();
    if (!step) return;
    settleAttempt();
    return step;
  }
  function rest() {
    const step = sequence.restManually();
    if (step) settleAttempt();
    return step;
  }
  function stepPlan() {
    const step = sequence.stepPlan();
    if (step) settleAttempt();
    return step;
  }
  function restByPlan() {
    const step = sequence.restByPlan();
    if (step) settleAttempt();
    return step;
  }
  /** 失败或完攀的那一刻把整段尝试写入记录；后续回看只读记录里的数值。 */
  function settleAttempt() {
    const result = sequence.result.value;
    if (!result) return;
    records.add(wall.route.value.id, result, sequence.steps.value);
  }
  function jump(index: number) {
    records.jump(index);
  }
  function open(item: Parameters<typeof records.open>[0]) {
    records.open(item);
  }
  function close() {
    records.close();
  }

  return {
    routeId: wall.routeId, routes, route: wall.route, shownRoute, shownClock, shownBalance,
    steps: sequence.steps, cursor: sequence.cursor, nextMove: sequence.nextMove, moveStep: sequence.moveStep,
    candidates: sequence.candidates, plan: sequence.plan, planBroken: sequence.planBroken,
    scheduled: sequence.scheduled, scheduledPreview: sequence.scheduledPreview, restOptions: sequence.restOptions, restStep: sequence.restStep,
    pendingRest: sequence.pendingRest, result: sequence.result, finished: sequence.finished, stuck: sequence.stuck,
    selected: sequence.selected, target: sequence.target, holdStates: sequence.holdStates,
    lowLimb, records, attempts: records.attempts, active: records.active, frame: records.frame,
    step: records.step, stored: records.stored,
    start, choosePlan, chooseRest, chooseLimb, chooseHold, rest, restByPlan, stepPlan, execute, jump, open, close, clearRest: sequence.clearRest,
  };
}
