<script setup lang="ts">
import { computed } from 'vue';
import { Activity, ChevronRight, Mountain, Target } from 'lucide-vue-next';
import { RouteList, WallBoard } from '../features/wall';
import { ClimberPose, LimbControls, limbNames } from '../features/limbs';
import { PlanPanel, StaminaGauge, limbMax } from '../features/stamina';
import { ActionPanel } from '../features/actions';
import { AttemptList, AttemptReview } from '../features/records';
import { useChallenge } from './useChallenge';

const {
  routeId, shownRoute, shownClock, shownBalance, step: reviewStep, nextMove, moveStep,
  candidates, plan, planBroken, scheduled, scheduledPreview, restOptions, restStep, pendingRest, result, finished,
  attempts, active, frame, stored, start, choosePlan, chooseRest, rest, restByPlan, execute,
  jump, open, close, clearRest, cursor, selected, target, holdStates, chooseLimb, chooseHold, stepPlan, stuck,
} = useChallenge();

const reviewing = computed(() => Boolean(active.value));
const shownMax = computed(() => limbMax(shownRoute.value));
const header = computed(() => reviewing.value ? '历史回看' : result.value === 'success' ? '已完攀' : result.value === 'fall' ? '已结束' : '抱石挑战');
const caption = computed(() => reviewing.value ? '历史记录 · 第 ' + (reviewStep.value + 1) + ' 段'
  : result.value === 'success' ? '完攀 · ' + cursor.value + ' 步'
    : result.value === 'fall' ? '坠落 · 可从挑战记录回看'
      : '既定顺序 · 第 ' + Math.min(cursor.value + 1, shownRoute.value.beta.length) + ' / ' + shownRoute.value.beta.length + ' 步');
const shownStates = computed(() => reviewing.value && frame.value
  ? { ...Object.fromEntries(Object.values(shownClock.value.contacts).map(id => [id, 'occupied'])), ...(frame.value.kind === 'move' ? { [frame.value.move.target]: 'target' } : {}) }
  : holdStates.value);
const attempted = computed(() => frame.value?.failure && frame.value.kind === 'move' ? frame.value.move.target
  : result.value === 'fall' && moveStep.value?.failure ? moveStep.value.move.target : null);
const poseLimb = computed(() => selected.value ?? (frame.value?.kind === 'move' ? frame.value.move.limb : nextMove.value?.limb ?? 'lh'));
/** 预览条：下一段的消耗量，休息则显示卸载恢复后的净变化。 */
const pendingDelta = computed(() => {
  const step = restStep.value ?? moveStep.value;
  return step ? Object.fromEntries(Object.entries(step.delta).map(([limb, change]) => [limb, -change])) : null;
});
const allCandidates = computed(() => candidates.value);
const maxShown = computed(() => Math.max(1, Math.min(6, restStep.value?.limit ?? 6)));
</script>

<template>
  <header class="masthead">
    <div class="brand"><span class="brand-icon"><Mountain :size="24" /></span><strong>CRUX</strong><span>攀岩路线挑战</span></div>
    <div class="top-status"><i></i> {{ header }}</div>
  </header>

  <main class="workspace">
    <div class="dashboard">
      <RouteList :active="routeId" :reviewing="reviewing" @choose="start" />
      <WallBoard :route="shownRoute" :states="shownStates" :locked="reviewing || finished" :caption="caption"
        @choose="chooseHold" @reset="start(routeId)">
        <template #climber>
          <ClimberPose :route="shownRoute" :contacts="shownClock.contacts" :selected="poseLimb" :attempted="attempted ?? undefined" />
        </template>
      </WallBoard>
      <aside class="console" aria-label="攀岩控制台">
        <div class="console-head"><Target :size="18" /><b>攀岩控制台</b></div>
        <div v-if="reviewing && frame && active">
          <StaminaGauge :stamina="frame.staminaAfter" :max="shownMax" :pending="null" />
          <AttemptReview :attempt="active" :frame="frame" :step="reviewStep" :max="shownRoute.restLimit" @jump="jump" @close="close" />
        </div>
        <template v-else>
          <StaminaGauge :stamina="shownClock.stamina" :max="shownMax" :pending="pendingDelta" />
          <div class="balance-line"><span><Activity :size="15" /> 当前支撑</span><b>{{ shownBalance.margin }} 余量</b></div>
          <div class="balance-line"><span>累计停留</span><b>{{ shownClock.rest }} / {{ shownRoute.restLimit }} 秒</b></div>
          <LimbControls :contacts="shownClock.contacts" :stamina="shownClock.stamina" :max="shownMax"
            :active="selected" :locked="finished" @choose="chooseLimb" />
          <ActionPanel :move="moveStep" :scheduled="scheduled" :scheduled-preview="scheduledPreview" :rest="restStep" :plan="plan" :plan-broken="planBroken"
            :finished="finished" :selected="selected" :target="target" :beta-target="nextMove?.target ?? null" :plan-active="Boolean(plan)"
            @execute="execute" @step-plan="stepPlan" @plan-rest="restByPlan" @manual-rest="rest" @clear-rest="clearRest" />
          <p v-if="stuck" class="plan-note" role="status">当前位置往后已无法按既定顺序完攀 —— 可手动调整手脚，或重开挑战。</p>
          <PlanPanel :candidates="allCandidates" :selected="plan" :route="shownRoute" :broken="planBroken" :locked="finished" @choose="choosePlan" />
          <div class="console-section manual-rest">
            <h2>手动休息</h2>
            <div class="limb-grid">
              <button v-for="option in restOptions" :key="option.limb" class="limb-button"
                :class="{ selected: pendingRest?.limb === option.limb }"
                :disabled="option.limit === 0 || finished" @click="chooseRest(option.limb, 1)">
                <small>{{ option.limb.toUpperCase() }}</small><b>{{ limbNames[option.limb] }}</b><span>可停 {{ option.limit }} 秒</span>
              </button>
            </div>
            <div v-if="pendingRest" class="rest-seconds">
              <button v-for="seconds in maxShown" :key="seconds" :disabled="seconds > (restStep?.limit ?? 0)"
                :class="{ current: pendingRest.seconds === seconds }" @click="chooseRest(pendingRest.limb, seconds)">{{ seconds }} 秒</button>
              <label v-if="(restStep?.limit ?? 0) > maxShown" class="rest-custom">
                整秒 <input type="number" min="1" :max="restStep?.limit ?? 1" :value="pendingRest.seconds"
                  @input="chooseRest(pendingRest.limb, Number(($event.target as HTMLInputElement).value) || 1)" /> 秒
              </label>
            </div>
          </div>
          <button v-if="result" class="review-button" @click="attempts[0] && open(attempts[0])">回看本次挑战 <ChevronRight :size="16" /></button>
        </template>
      </aside>
    </div>
    <AttemptList :attempts="attempts" :stored="stored" @open="open" />
  </main>
</template>
