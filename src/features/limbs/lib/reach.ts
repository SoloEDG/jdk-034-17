import { clamp, distance } from '../../../shared/geometry';
import type { Contacts, Limb, Route } from '../../../shared/types';
import { grip, holdAt } from '../../wall/lib/holds';
import { fatiguePenalty } from '../../stamina/lib/cost';
import { body } from './support';

export function isHand(limb: Limb) {
  return limb === 'lh' || limb === 'rh';
}

/** 抓握距离受该肢体自身余量影响：越接近见底，越够不到远处。 */
export function measureReach(route: Route, contacts: Contacts, limb: Limb, target: string, stamina: number, max: number) {
  const hold = holdAt(route, target);
  const center = body(route, contacts);
  const hand = isHand(limb);
  const origin = { x: center.x + (limb.startsWith('l') ? -18 : 18), y: center.y + (hand ? -33 : 26) };
  const fatigue = max > 0 ? clamp(1 - stamina / max, 0, 1) : 0;
  const reach = Math.round((hand ? 169 : 130) + grip[hold.kind].reach - route.tilt * .45 - fatigue * fatiguePenalty);
  return {
    distance: Math.round(distance(origin, hold)),
    travel: distance(holdAt(route, contacts[limb]), hold),
    reach,
    fatigue,
  };
}
