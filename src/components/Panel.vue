<script setup lang="ts">
import type { Component } from 'vue'
import Tip from './Tip.vue'
import UiIcon from './UiIcon.vue'
import type { TipKey } from '../data/tips'

defineProps<{
  title: string
  icon?: Component
  tipKey?: TipKey
  tip?: string
}>()
</script>

<template>
  <section class="panel">
    <header class="panel__head">
      <div class="panel__title-row">
        <div class="panel__title-text">
          <UiIcon v-if="icon" :icon="icon" />
          <h2 v-if="!tipKey && !tip">{{ title }}</h2>
          <Tip v-else as="h2" :tip-key="tipKey" :tip="tip">{{ title }}</Tip>
        </div>
        <div v-if="$slots.action" class="panel__action no-capture">
          <slot name="action" />
        </div>
      </div>
    </header>
    <div class="panel__body">
      <slot />
    </div>
  </section>
</template>
