<script setup lang="ts">
import { ArrowUpRight, MoveUpRight, TimerReset, TriangleAlert } from 'lucide-vue-next';
import type { Limb, MoveStep, PlanCandidate, RestStep } from '../../../shared/types';
import { limbNames } from '../../limbs';
import { failures } from '../lib/failures';
import { formatPlan } from '../../stamina/lib/planner';

defineProps<{
  move: MoveStep | null;
  scheduled: { limb: Limb; seconds: number } | null;
  scheduledPreview: RestStep | null;
  rest: RestStep | null;
  plan: PlanCandidate | null;
  planBroken: boolean;
  planActive: boolean;
  finished: boolean;
  selected: Limb | null;
  target: string | null;
  betaTarget: string | null;
}>();
defineEmits<{ execute: []; planRest: []; manualRest: []; stepPlan: []; clearRest: [] }>();
</script>

<template>
  <section class="console-section action-panel" aria-label="动作执行">
    <h2>{{ selected ? '临时改动作' : '既定动作 · 下一动' }}</h2>
    <dl v-if="move" class="action-data">
      <div><dt>{{ limbNames[move.move.limb] }} → {{ move.move.target }}</dt><dd>−{{ move.cost }} 余量</dd></div>
      <div><dt>距离 / 可触及</dt><dd>{{ move.distance }} / {{ move.reach }}</dd></div>
      <div><dt>离点 / 落点支撑余量</dt><dd>{{ move.support.margin }} / {{ move.landing.margin }}</dd></div>
      <div><dt>本段耗时 / 支点</dt><dd>{{ move.seconds }} 秒 / {{ move.before[move.move.limb] }} → {{ move.next[move.move.limb] }}</dd></div>
    </dl>
    <div v-else class="no-action"><MoveUpRight :size="18" />{{
      finished ? '挑战已结束' : selected ? '点选所选肢体够得到的岩点' : '没有可预览的动作'
    }}</div>
    <p v-if="move?.failure" class="action-warning" role="status"><TriangleAlert :size="15" /> {{ failures[move.failure] }}</p>
    <p v-if="move && betaTarget && move.move.target !== betaTarget && !move.failure" class="plan-note" role="status">
      这一步偏离了既定顺序（原定 {{ betaTarget }}），执行后剩余休息不再照搬计划。
    </p>

    <div v-if="scheduled" class="plan-step" :class="{ broken: planBroken }">
      <div><TimerReset :size="15" /><span>计划休息：卸下{{ limbNames[scheduled.limb] }} {{ scheduled.seconds }} 秒</span></div>
      <small v-if="scheduledPreview">恢复 +{{ scheduledPreview.recovery }}，支撑余量 {{ scheduledPreview.support.margin }}，本段停留 {{ scheduledPreview.seconds }} 秒</small>
      <button class="rest-execute" :disabled="finished" @click="$emit('planRest')">按计划休息</button>
    </div>
    <p v-else-if="planBroken" class="plan-note" role="status">已临时改动，剩余的休息不再自动照搬原计划。</p>

    <div v-if="rest" class="rest-preview">
      <div class="rest-head"><b>拟休息 · 卸下{{ limbNames[rest.limb] }}</b><button class="icon-text" @click="$emit('clearRest')">取消</button></div>
      <dl class="action-data">
        <div><dt>停留 / 最长可停留</dt><dd>{{ rest.seconds }} / {{ rest.limit }} 秒</dd></div>
        <div><dt>卸载肌群恢复</dt><dd>+{{ rest.recovery }}</dd></div>
        <div><dt>支撑余量</dt><dd>{{ rest.support.margin }}</dd></div>
        <div><dt>承重肌群本段消耗</dt><dd>{{ limbNames[rest.limb] }} 卸下，其余照常</dd></div>
      </dl>
      <p v-if="rest.failure" class="action-warning" role="status">{{ failures[rest.failure] }}</p>
      <button class="rest-execute" :disabled="finished || rest.seconds <= 0" @click="$emit('manualRest')">执行休息</button>
    </div>

    <button v-if="planActive && !planBroken && plan" class="execute" :disabled="finished || (!move && !scheduled)" @click="$emit('stepPlan')">照计划走下一步 <ArrowUpRight :size="17" /></button>
    <button class="execute" :class="{ secondary: planActive && !planBroken && plan }" :disabled="!move || finished" @click="$emit('execute')">执行动作 <ArrowUpRight :size="17" /></button>
    <p v-if="plan" class="plan-note">当前计划：{{ formatPlan(plan) }}</p>
  </section>
</template>
