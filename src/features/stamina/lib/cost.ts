import type { Limb, LimbStamina, Route } from '../../../shared/types';
import { grip } from '../../wall/lib/holds';

export const bodyLimbs: Limb[] = ['lh', 'rh', 'lf', 'rf'];

/** 抓握余量见底时最多少够到多少距离。 */
export const fatiguePenalty = 10;

export function limbMax(route: Route) {
  return Math.round(route.energy / bodyLimbs.length * 10) / 10;
}

export function initialStamina(route: Route): LimbStamina {
  const max = limbMax(route);
  return { lh: max, rh: max, lf: max, rf: max };
}

/**
 * 仍承重的肌群每秒的消耗速率：抓握材质决定基础负荷，路线仰角与身体拉伸再叠加。
 * 只与站姿和岩点有关，与当前体力无关。
 */
export function loadRate(route: Route, kind: keyof typeof grip, span: number) {
  const material = grip[kind].load * .18;
  const tilt = route.tilt * .009;
  const stretch = Math.max(0, span - 96) * .004;
  return round2(.3 + material + tilt + stretch);
}

/** 主动迈步的发力消耗：由迈出的那条肢体独自承担。 */
export function moveEffort(travel: number, kind: keyof typeof grip, tilt: number, support: number) {
  const reachCost = Math.max(1, Math.ceil(travel / 44));
  const leverageCost = Math.max(0, Math.ceil(2 - support));
  return 1 + reachCost + grip[kind].cost + Math.floor(tilt / 9) + leverageCost;
}

export function staminaBand(remaining: number, max: number) {
  const ratio = max > 0 ? remaining / max : 0;
  return ratio <= .2 ? 'low' : ratio <= .45 ? 'medium' : 'high';
}

export function lowestLimb(stamina: LimbStamina): { limb: Limb; value: number } {
  return bodyLimbs.reduce((low, limb) => stamina[limb] < low.value ? { limb, value: stamina[limb] } : low, { limb: 'lh' as Limb, value: stamina.lh });
}

export function exhausted(stamina: LimbStamina): Limb | null {
  for (const limb of bodyLimbs) if (stamina[limb] < 0) return limb;
  return null;
}

export function round1(value: number) {
  return Math.round(value * 10) / 10;
}

export function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export function roundStamina(stamina: LimbStamina): LimbStamina {
  return { lh: round1(stamina.lh), rh: round1(stamina.rh), lf: round1(stamina.lf), rf: round1(stamina.rf) };
}

export function clampStamina(stamina: LimbStamina, max: number): LimbStamina {
  return {
    lh: Math.min(max, Math.max(0, stamina.lh)), rh: Math.min(max, Math.max(0, stamina.rh)),
    lf: Math.min(max, Math.max(0, stamina.lf)), rf: Math.min(max, Math.max(0, stamina.rf)),
  };
}
