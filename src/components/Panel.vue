<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
}>()
</script>

<template>
  <section class="panel">
    <header class="panel__head">
      <h2>{{ title }}</h2>
      <p v-if="subtitle" class="panel__sub">{{ subtitle }}</p>
    </header>
    <div class="panel__body">
      <slot />
    </div>
  </section>
</template>
