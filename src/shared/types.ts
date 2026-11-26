export type Limb = 'lh' | 'rh' | 'lf' | 'rf';
export type Contacts = Record<Limb, string>;
export type LimbStamina = Record<Limb, number>;
export type HoldKind = 'jug' | 'edge' | 'slope' | 'step';

export interface Point {
  x: number;
  y: number;
}

export interface Hold extends Point {
  id: string;
  kind: HoldKind;
  angle: number;
}

export interface Move {
  limb: Limb;
  target: string;
}

export interface Route {
  id: string;
  name: string;
  grade: string;
  color: string;
  tilt: number;
  /** 四块肌群共享的总表上限，平均分给左右手脚 */
  energy: number;
  start: Contacts;
  finish: string;
  holds: Hold[];
  /** 路线既定的动作顺序 */
  beta: Move[];
  /** 单次动作占用的时间（秒） */
  stepSeconds: number;
  /** 路线允许在休息位停留的累计时长（秒），只能按整秒分配 */
  restLimit: number;
  /** 被卸载的肌群每秒恢复的点数 */
  restRecovery: number;
}

export interface Balance {
  margin: number;
  span: number;
}

export type Failure = 'reach' | 'support' | 'energy';

export interface StepBase {
  kind: 'move' | 'rest';
  /** 本段实际占用的整秒数 */
  seconds: number;
  support: Balance;
  failure: Failure | null;
  /** 体力见底时最先耗尽的肌群 */
  failing: Limb | null;
  staminaBefore: LimbStamina;
  staminaAfter: LimbStamina;
  /** 每块肌群本段的带符号变化：负数为消耗，正数为恢复 */
  delta: LimbStamina;
  timeBefore: number;
  timeAfter: number;
  /** 本段最多允许的整秒数（动作段固定为 stepSeconds） */
  limit: number;
}

export interface MoveStep extends StepBase {
  kind: 'move';
  move: Move;
  before: Contacts;
  next: Contacts;
  cost: number;
  distance: number;
  reach: number;
  landing: Balance;
}

export interface RestStep extends StepBase {
  kind: 'rest';
  limb: Limb;
  contacts: Contacts;
  /** 被卸载肌群本段恢复的点数 */
  recovery: number;
  /** 请求的整秒数，超过 limit 时会被截断 */
  requested: number;
}

export type Step = MoveStep | RestStep;
export type MoveRecord = MoveStep;
export type RestRecord = RestStep;

export interface Attempt {
  id: string;
  routeId: string;
  result: 'success' | 'fall';
  steps: Step[];
  at: number;
}

export interface PlanRest {
  /** 0 为起步站位，i 为完成第 i 个动作后的站位 */
  stance: number;
  limb: Limb;
  seconds: number;
}

export interface PlanCandidate {
  id: string;
  rests: PlanRest[];
  minLimb: Limb;
  minValue: number;
  finalStamina: LimbStamina;
  restSeconds: number;
  totalTime: number;
}
