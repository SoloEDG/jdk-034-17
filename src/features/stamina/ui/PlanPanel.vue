<script setup lang="ts">
import { Route as RouteIcon, TimerReset } from 'lucide-vue-next';
import type { PlanCandidate, Route } from '../../../shared/types';
import { limbNames } from '../../limbs';
import { formatPlan } from '../lib/planner';

defineProps<{ candidates: PlanCandidate[]; selected: PlanCandidate | null; route: Route; broken: boolean; locked: boolean }>();
defineEmits<{ choose: [candidate: PlanCandidate | null] }>();
</script>

<template>
  <section class="console-section plan-panel" aria-label="休息计划">
    <div class="section-heading"><h2><RouteIcon :size="16" /> 休息计划</h2><span>{{ candidates.length }} 个互不占优</span></div>
    <p class="plan-hint">按“最低肌群余量 / 总用时”取舍，同一组数字只保留最短用时。停留按整秒计，累计不超过 {{ route.restLimit }} 秒。</p>
    <p class="plan-tip">只盯着最先见底的那块肌群一路补满，往往会挤掉后面唯一能让另一块肌群离墙的机会；下面的候选已按整条路线权衡。</p>
    <p v-if="broken" class="plan-note" role="status">已临时改动，剩余休息不再自动照搬原计划。</p>
    <div class="plan-list">
      <button v-for="candidate in candidates" :key="candidate.id" class="plan-card"
        :class="{ current: selected?.id === candidate.id }" :aria-pressed="selected?.id === candidate.id"
        :disabled="locked" @click="$emit('choose', selected?.id === candidate.id ? null : candidate)">
        <span class="plan-score"><b>{{ candidate.minValue }}</b><small>最低 {{ limbNames[candidate.minLimb] }}</small></span>
        <span class="plan-time"><b>剩余 {{ candidate.totalTime }} 秒</b><small>休息 {{ candidate.restSeconds }} 秒</small></span>
        <span class="plan-body">{{ formatPlan(candidate) }}</span>
      </button>
    </div>
    <p v-if="!candidates.length" class="empty">按当前顺序没有可行计划</p>
    <button v-if="selected" class="plan-clear" :disabled="locked" @click="$emit('choose', null)"><TimerReset :size="15" /> 取消计划，手动安排</button>
  </section>
</template>
