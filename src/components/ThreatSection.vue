<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import { fetchThreatScore } from '../services/cloudflare'
import type { ThreatScoreInfo } from '../types'

const info = ref<ThreatScoreInfo>({ score: null, status: 'loading' })

onMounted(async () => {
  info.value = await fetchThreatScore()
})
</script>

<template>
  <Panel
    title="Cloudflare IP Threat Score"
    subtitle="测试你的 IP 当前在 Cloudflare 的声誉"
  >
    <div class="threat">
      <p class="threat__score" :data-state="info.status">
        <template v-if="info.status === 'loading'">正在获取威胁指数…</template>
        <template v-else-if="info.status === 'ok'">
          Cloudflare 威胁指数是 <strong>{{ info.score }}</strong>
        </template>
        <template v-else>Cloudflare 威胁指数获取失败</template>
      </p>
      <p v-if="info.message" class="muted">{{ info.message }}</p>
      <p class="threat__desc">
        Cloudflare 会对每个请求进行风险评估。0 表示低风险，高于 10 代表被判定为爬虫或者垃圾邮件发送者，高于 40 代表被判定为有严重不良行为的 IP（如僵尸网络等）。这个数值一般不会大于 60。
      </p>
    </div>
  </Panel>
</template>
