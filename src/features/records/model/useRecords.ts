import { computed, ref } from 'vue';
import type { Attempt, Step } from '../../../shared/types';
import { migrateLegacy, readAttempts, saveAttempts } from '../lib/storage';

export function useRecords() {
  const attempts = ref<Attempt[]>([]);
  const active = ref<Attempt | null>(null);
  const step = ref(0);
  const stored = ref(true);
  const frame = computed<Step | null>(() => active.value?.steps[step.value] ?? null);

  // 先尝试迁移旧版记录，再读当前版本的存档。
  const legacy = migrateLegacy(window.localStorage);
  if (legacy.length) saveAttempts(window.localStorage, [...legacy, ...readAttempts(window.localStorage)].slice(0, 30));
  attempts.value = readAttempts(window.localStorage);
  function add(routeId: string, result: Attempt['result'], steps: Step[]) {
    const item = { id: crypto.randomUUID(), routeId, result, steps: [...steps], at: Date.now() };
    attempts.value = [item, ...attempts.value].slice(0, 30);
    stored.value = saveAttempts(window.localStorage, attempts.value);
    return item;
  }
  function open(attempt: Attempt) {
    active.value = attempt;
    step.value = attempt.steps.length - 1;
  }
  function jump(index: number) {
    if (active.value && Number.isInteger(index) && index >= 0 && index < active.value.steps.length) step.value = index;
  }
  function close() {
    active.value = null;
    step.value = 0;
  }

  return { attempts, active, frame, step, stored, add, open, jump, close };
}
