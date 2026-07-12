<script setup lang="ts">
import { onMounted, ref } from 'vue'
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
  <Panel
    title="Cloudflare IP Threat Score"
    tip-key="threat"
    subtitle="测试你的 IP 当前在 Cloudflare 的声誉"
  >
    <div class="threat">
      <p class="threat__score" :data-state="info.status">
        <template v-if="info.status === 'loading'">正在获取威胁指数…</template>
        <template v-else-if="info.status === 'ok'">
          <Tip tip-key="threat">Cloudflare 威胁指数</Tip>
          是 <strong>{{ info.score }}</strong>
        </template>
        <template v-else>
          <Tip tip-key="threat">Cloudflare 威胁指数</Tip>
          获取失败
        </template>
      </p>
      <p v-if="info.message" class="muted">{{ info.message }}</p>
    </div>
  </Panel>
</template>
