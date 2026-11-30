<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon: Component
}>()
</script>

<template>
  <!-- 24px transparent box, 18px glyph, 1.5px stroke (2 units of the 24-unit viewBox at 18px). -->
  <span class="icon" aria-hidden="true">
    <component :is="icon" :size="18" :stroke-width="2" />
  </span>
</template>
