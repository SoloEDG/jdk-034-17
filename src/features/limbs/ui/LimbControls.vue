<script setup lang="ts">
import type { Contacts, Limb, LimbStamina } from '../../../shared/types';
import { limbNames, limbs, limbTags } from '../lib/support';

defineProps<{ contacts: Contacts; stamina: LimbStamina; max: number; active: Limb | null; locked: boolean }>();
defineEmits<{ choose: [limb: Limb] }>();
</script>

<template>
  <section class="console-section" aria-label="肢体落点">
    <h2>肢体落点 · 点选可临时改动作</h2>
    <div class="limb-grid">
      <button v-for="limb in limbs" :key="limb" class="limb-button"
        :class="{ selected: active === limb, spent: stamina[limb] <= 0 }" :disabled="locked"
        :aria-pressed="active === limb" :aria-label="limbNames[limb]"
        @click="$emit('choose', limb)">
        <small>{{ limbTags[limb] }}</small><b>{{ limbNames[limb] }}</b><span>{{ contacts[limb] }}</span>
        <em>{{ stamina[limb] }}/{{ max }}</em>
      </button>
    </div>
  </section>
</template>
