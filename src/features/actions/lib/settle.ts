import type { Attempt, Route, Step } from '../../../shared/types';

/** 判定一次尝试的结局：任何一段失败即坠落；全程走完既定顺序即完攀。 */
export function outcome(route: Route, steps: Step[]): Attempt['result'] | null {
  if (!steps.length) return null;
  if (steps.some(step => step.failure)) return 'fall';
  const reached = steps.some(step => step.kind === 'move'
    && step.move.target === route.finish
    && (step.before[step.move.limb] !== route.finish));
  return reached ? 'success' : null;
}
