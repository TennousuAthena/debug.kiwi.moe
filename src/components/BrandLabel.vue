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
    <span class="icon" aria-hidden="true">
      <svg :viewBox="icon.viewBox" width="18" height="18">
        <path :d="icon.path" fill="currentColor" />
      </svg>
    </span>
    <span class="brand-with-icon__text">{{ label }}</span>
  </span>
</template>
