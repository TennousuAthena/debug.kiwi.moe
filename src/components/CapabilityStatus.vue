<script setup lang="ts">
import { computed } from 'vue'
import { capabilityLevel } from '../utils/capability'

const props = defineProps<{
  text: string
}>()

const level = computed(() => capabilityLevel(props.text))
</script>

<template>
  <span class="cap-status" :data-level="level || undefined">
    <svg
      v-if="level === 'ok'"
      class="cap-status__icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.18" />
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M4.5 8.2 7 10.7 11.5 5.5"
      />
    </svg>
    <svg
      v-else-if="level === 'partial'"
      class="cap-status__icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.18" />
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        d="M4.5 8h7"
      />
    </svg>
    <svg
      v-else-if="level === 'unknown'"
      class="cap-status__icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.18" />
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        d="M6.1 6.2a2 2 0 0 1 3.7 1c0 1.2-1.8 1.6-1.8 2.8"
      />
      <circle cx="8" cy="12" r="0.85" fill="currentColor" />
    </svg>
    <svg
      v-else-if="level === 'fail'"
      class="cap-status__icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.18" />
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        d="m5.2 5.2 5.6 5.6M10.8 5.2l-5.6 5.6"
      />
    </svg>
    <span class="cap-status__text">{{ text }}</span>
  </span>
</template>
