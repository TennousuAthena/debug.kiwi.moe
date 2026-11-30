<script setup lang="ts">
import { computed } from 'vue'
import { CloseCircle, Information, MinusCirlce, TickCircle } from 'reicon-vue'
import UiIcon from './UiIcon.vue'
import { capabilityLevel } from '../utils/capability'

const props = defineProps<{
  text: string
}>()

const ICONS = {
  ok: TickCircle,
  partial: MinusCirlce,
  unknown: Information,
  fail: CloseCircle,
}

const level = computed(() => capabilityLevel(props.text))
</script>

<template>
  <span class="cap-status" :data-level="level || undefined">
    <UiIcon v-if="level" :icon="ICONS[level]" />
    <span class="cap-status__text">{{ text }}</span>
  </span>
</template>
