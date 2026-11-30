<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Routing5 } from 'reicon-vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { fetchPopProbes } from '../services/pop'
import { diagnostics } from '../composables/diagnostics'
import type { PopProbe } from '../types'
import type { TipKey } from '../data/tips'

const probes = ref<PopProbe[]>([])
const loading = ref(true)

const labelTip: Record<string, TipKey> = {
  POP: 'pop',
  CDN: 'cdn',
}

onMounted(async () => {
  probes.value = await fetchPopProbes()
  diagnostics.pops = probes.value
  loading.value = false
})
</script>

<template>
  <Panel :icon="Routing5" title="Cloudflare POP / CDN 延迟" tip-key="pop">
    <div v-if="loading" class="skeleton-list">
      <div class="skeleton-row" /><div class="skeleton-row" />
    </div>
    <div v-else class="pop-grid">
      <ul v-for="item in probes" :key="item.name" class="kv-list" :data-state="item.status">
        <li class="kv-row">
          <Tip class="label" :tip-key="labelTip[item.label] || 'pop'">{{ item.name }}</Tip>
          <strong>{{ item.pop }}</strong>
        </li>
        <li class="kv-row">
          <Tip class="label" tip-key="rtt">HTTP RTT</Tip>
          <span>{{ item.rtt ?? '—' }} ms</span>
        </li>
      </ul>
    </div>
  </Panel>
</template>
