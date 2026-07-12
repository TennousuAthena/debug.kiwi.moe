<script setup lang="ts">
import { computed } from 'vue'
import { resolveBrandIcon, type BrandIconKind } from '../utils/brand-icons'

const props = defineProps<{
  kind: BrandIconKind
  label: string
}>()

const icon = computed(() => resolveBrandIcon(props.kind, props.label))
</script>

<template>
  <span class="brand-with-icon">
    <svg
      class="brand-with-icon__svg"
      :viewBox="icon.viewBox"
      aria-hidden="true"
    >
      <path :d="icon.path" fill="currentColor" />
    </svg>
    <span class="brand-with-icon__text">{{ label }}</span>
  </span>
</template>
