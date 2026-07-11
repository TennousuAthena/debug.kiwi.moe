<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import { fetchPopProbes } from '../services/pop'
import type { PopProbe } from '../types'

const probes = ref<PopProbe[]>([])
const loading = ref(true)

onMounted(async () => {
  probes.value = await fetchPopProbes()
  loading.value = false
})
</script>

<template>
  <Panel title="Cloudflare POP / CDN 延迟">
    <div v-if="loading" class="skeleton-list">
      <div class="skeleton-row" /><div class="skeleton-row" />
    </div>
    <div v-else class="pop-grid">
      <article v-for="item in probes" :key="item.name" class="pop-card" :data-state="item.status">
        <div class="pop-card__meta">
          <span class="label">{{ item.label }}</span>
          <strong>{{ item.pop }}</strong>
        </div>
        <div class="pop-card__meta">
          <span class="label">HTTP RTT</span>
          <strong>{{ item.rtt ?? '—' }} ms</strong>
        </div>
        <p class="muted">{{ item.name }}</p>
      </article>
    </div>
  </Panel>
</template>
