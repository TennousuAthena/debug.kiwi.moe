<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ShieldSecurity } from 'reicon-vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { fetchThreatScore } from '../services/cloudflare'
import { diagnostics } from '../composables/diagnostics'
import type { ThreatScoreInfo } from '../types'

const info = ref<ThreatScoreInfo>({ score: null, status: 'loading' })

onMounted(async () => {
  info.value = await fetchThreatScore()
  diagnostics.threat = info.value
})
</script>

<template>
  <Panel :icon="ShieldSecurity" title="Cloudflare IP Threat Score" tip-key="threat">
    <div v-if="info.status === 'loading'" class="skeleton-row" />
    <ul v-else class="kv-list">
      <li class="kv-row">
        <Tip class="label" tip-key="threat">威胁指数</Tip>
        <strong v-if="info.status === 'ok'" class="accent">{{ info.score }}</strong>
        <span v-else class="fail-text">获取失败</span>
      </li>
      <li v-if="info.message" class="kv-row">
        <span class="label">备注</span>
        <span class="muted">{{ info.message }}</span>
      </li>
    </ul>
  </Panel>
</template>
