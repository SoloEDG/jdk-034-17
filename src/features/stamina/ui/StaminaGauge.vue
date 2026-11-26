<script setup lang="ts">
import { Zap } from 'lucide-vue-next';
import { computed } from 'vue';
import type { Limb, LimbStamina } from '../../../shared/types';
import { bodyLimbs, lowestLimb, staminaBand } from '../lib/cost';
import { limbNames, limbTags } from '../../limbs/lib/support';

const props = defineProps<{ stamina: LimbStamina; max: number; pending?: Partial<LimbStamina> | null }>();
const low = computed(() => lowestLimb(props.stamina));
const band = computed(() => staminaBand(low.value.value, props.max));
function percent(limb: Limb) {
  return Math.max(0, Math.min(100, props.stamina[limb] / props.max * 100));
}
/** 预览条覆盖“余量 → 本段之后”的区间，消耗与恢复都画在这一段上。 */
function previewRange(limb: Limb) {
  const pending = props.pending?.[limb] ?? 0;
  const next = Math.max(0, Math.min(props.max, props.stamina[limb] - pending));
  const from = Math.min(percent(limb), next / props.max * 100);
  return { left: from + '%', width: Math.abs(percent(limb) - next / props.max * 100) + '%' };
}
</script>

<template>
  <div class="energy" :class="band">
    <div class="energy-line"><span><Zap :size="15" /> 肌群余量</span><b data-energy>{{ low.value }}<small> / {{ max }}</small></b></div>
    <div class="limb-meters">
      <div v-for="limb in bodyLimbs" :key="limb" class="limb-meter" :class="{ low: limb === low.limb }"
        role="meter" :aria-label="limbNames[limb] + '余量'" :aria-valuenow="stamina[limb]" :aria-valuemax="max">
        <small>{{ limbTags[limb] }}</small>
        <div class="energy-meter">
          <i :style="{width: percent(limb) + '%'}"></i>
          <em v-if="pending?.[limb]" :style="previewRange(limb)"></em>
        </div>
        <b>{{ stamina[limb] }}</b>
      </div>
    </div>
  </div>
</template>
