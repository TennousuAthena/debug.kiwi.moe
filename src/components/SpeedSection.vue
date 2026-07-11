<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import { runSpeedSample } from '../services/speedtest'
import type { SpeedSample } from '../types'

const sample = ref<SpeedSample | null>(null)
const loading = ref(true)

async function run() {
  loading.value = true
  sample.value = await runSpeedSample()
  loading.value = false
}

onMounted(run)
</script>

<template>
  <Panel title="网络速度测试">
    <div class="speed">
      <div class="speed__meter" :data-state="loading ? 'loading' : sample?.status">
        <template v-if="loading">测速中…</template>
        <template v-else-if="sample?.status === 'ok'">
          <span class="speed__value">{{ sample.mbps }}</span>
          <span class="speed__unit">Mbps</span>
        </template>
        <template v-else>测速失败</template>
      </div>
      <p v-if="sample?.status === 'ok'" class="muted">
        下载 {{ (sample.bytes / 1_000_000).toFixed(2) }} MB · 耗时 {{ sample.durationMs }} ms
        · via Cloudflare Speed
      </p>
      <button class="btn" type="button" :disabled="loading" @click="run">重新测速</button>
      <p class="powered">Powered by Cloudflare Speed</p>
    </div>
  </Panel>
</template>
