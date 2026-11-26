<script setup lang="ts">
import { ChevronLeft, ChevronRight, X } from 'lucide-vue-next';
import type { Attempt, Limb, Step } from '../../../shared/types';
import { limbNames } from '../../limbs';
import { failures } from '../../actions/lib/failures';

defineProps<{ attempt: Attempt; frame: Step; step: number; max: number; legacy?: boolean }>();
defineEmits<{ jump: [index: number]; close: [] }>();

function describe(step: Step) {
  return step.kind === 'move'
    ? limbNames[step.move.limb] + ' ' + step.before[step.move.limb] + ' → ' + step.move.target
    : '休息 · 卸下' + limbNames[step.limb] + ' ' + step.seconds + ' 秒';
}
function shift(step: Step) {
  return (['lh', 'rh', 'lf', 'rf'] as Limb[]).map(limb => ({ limb, change: step.delta[limb], value: step.staminaAfter[limb] }));
}
</script>

<template>
  <section class="console-section replay" aria-label="动作回看">
    <div class="section-heading"><h2>动作回看</h2>
      <button class="icon-button" aria-label="关闭回看" @click="$emit('close')"><X :size="17" /></button>
    </div>
    <div class="review-nav">
      <button class="icon-button" aria-label="上一步" :disabled="step === 0" @click="$emit('jump',step-1)"><ChevronLeft :size="17" /></button>
      <b>第 {{ step + 1 }} / {{ attempt.steps.length }} 段</b>
      <button class="icon-button" aria-label="下一步" :disabled="step === attempt.steps.length - 1" @click="$emit('jump',step+1)"><ChevronRight :size="17" /></button>
    </div>
    <dl class="action-data">
      <div><dt>{{ frame.kind === 'move' ? '动作' : '休息' }}</dt><dd>{{ describe(frame) }}</dd></div>
      <div><dt>本段耗时</dt><dd>{{ frame.seconds }} 秒（累计 {{ frame.timeAfter }} / {{ max }} 秒）</dd></div>
      <div v-if="frame.kind === 'move'">
        <dt>主动发力</dt><dd>{{ limbNames[frame.move.limb] }} −{{ frame.cost }}</dd>
      </div>
      <div v-else><dt>卸载恢复</dt><dd>{{ limbNames[frame.limb] }} +{{ frame.recovery }}</dd></div>
      <div><dt>支撑余量</dt><dd>{{ frame.support.margin }}</dd></div>
    </dl>
    <div v-if="legacy" class="plan-note" role="status">旧版记录没有分肌群明细，仅保留动作与支撑数据。</div>
    <div v-else class="limb-shifts">
      <div v-for="item in shift(frame)" :key="item.limb">
        <small>{{ limbNames[item.limb] }}</small>
        <b :class="{ gain: item.change > 0, loss: item.change < 0 }">{{ item.change > 0 ? '+' : '' }}{{ item.change }}</b>
        <span>→ {{ item.value }}</span>
      </div>
    </div>
    <p v-if="frame.failure" class="action-warning" role="status">{{ failures[frame.failure] }}</p>
  </section>
</template>
