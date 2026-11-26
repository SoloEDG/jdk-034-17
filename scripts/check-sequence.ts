import { effectScope, nextTick } from 'vue';
import { useSequence } from '../src/features/actions/model/useSequence';
import { routes } from '../src/features/wall/lib/routes';

// 预览 ↔ 执行 ↔ 记录：逐字段比对，并核对计划承诺的余量与停留时长。
let bad = 0;
for (const route of routes) {
  for (const planIndex of [0, 1, -1]) {
    const scope = effectScope();
    const seq = scope.run(() => useSequence(() => route))!;
    await nextTick();
    const plan = planIndex >= 0 ? seq.candidates.value[planIndex] ?? null : null;
    seq.choosePlan(plan); await nextTick();
    let guard = 0;
    let mismatch = 0;
    while (!seq.finished.value && guard++ < 50) {
      const scheduled = seq.scheduledPreview.value;
      const nextStep = seq.betaStep.value;
      const usePlan = Boolean(seq.scheduled.value);
      const expected = usePlan ? scheduled : nextStep;
      const ran = seq.stepPlan();
      await nextTick();
      if (!ran || !expected) continue;
      const fields: Array<keyof typeof ran> = ['seconds', 'support', 'staminaBefore', 'staminaAfter', 'delta', 'timeBefore', 'timeAfter', 'failure', 'failing', 'limit'];
      for (const field of fields) {
        if (JSON.stringify(ran[field]) !== JSON.stringify(expected[field])) { mismatch++; console.log('MISMATCH', route.id, field, JSON.stringify(ran[field]), JSON.stringify(expected[field])); }
      }
      if (ran.kind !== expected.kind) mismatch++;
    }
    const min = Math.min(...Object.values(seq.clock.value.stamina).map(Number));
    const okPlan = plan ? Math.abs(min - plan.minValue) < 1e-9 && seq.clock.value.rest === plan.restSeconds && seq.result.value === 'success' : true;
    if (mismatch || !okPlan) { bad++; console.log('FAIL', route.id, 'plan', planIndex, 'mismatch', mismatch, 'min', min, 'planMin', plan?.minValue, 'result', seq.result.value, 'rest', seq.clock.value.rest, plan?.restSeconds); }
    else console.log('OK', route.id, 'plan', planIndex, 'result', seq.result.value, 'min', min, 'rest', seq.clock.value.rest);
    scope.stop();
  }
}
if (bad) throw new Error('sequence check failed: ' + bad);
console.log('all preview/record checks passed');
