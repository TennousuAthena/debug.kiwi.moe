<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Gauge } from 'reicon-vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { DEFAULT_BYTES, LARGE_BYTES, runSpeedSample } from '../services/speedtest'
import { diagnostics } from '../composables/diagnostics'
import type { SpeedSample } from '../types'
import { faviconUrl } from '../utils/favicon'

const sample = ref<SpeedSample | null>(null)
const loading = ref(true)
let inflight = false

const externalTests: Array<{ name: string; href: string; icon?: string }> = [
  { name: 'Cloudflare Speed', href: 'https://speed.cloudflare.com/' },
  { name: 'fast.com', href: 'https://fast.com/' },
  { name: 'Speedtest.net', href: 'https://www.speedtest.net/' },
  { name: 'Speedtest.cn', href: 'https://www.speedtest.cn/' },
  { name: 'Google Fiber', href: 'https://fiber.google.com/speedtest/' },
  { name: '中科大测速', href: 'https://test.ustc.edu.cn/' },
  {
    name: '花瓣测速',
    href: 'https://hoas.drcn.agconnect.link/892ab8e8f7f7a8c8e78950e5bff56328a1942e2c2d2e567a77bcc6e5b9ce145d',
    icon: 'https://contentcenter-drcn.dbankcdn.cn/img/pub_1/ScenarizedDist_Resource_100_1/80/v3/F5FRJ1uvRxaFhKhDyrjJ-g/9Ix05GrWTwaT0iQ2SGBkzw.webp/source.png',
  },
]

function linkIcon(item: { href: string; icon?: string }) {
  return item.icon || faviconUrl(item.href)
}

function hideBrokenFavicon(event: Event) {
  const img = event.target as HTMLImageElement
  img.hidden = true
}

function formatSampleSize(bytes: number): string {
  const mib = bytes / (1024 * 1024)
  if (Math.abs(mib - Math.round(mib)) < 0.05) return `${Math.round(mib)} MiB`
  return `${(bytes / 1_000_000).toFixed(2)} MB`
}

async function run(bytes = DEFAULT_BYTES) {
  if (inflight) return
  inflight = true
  loading.value = true
  try {
    sample.value = await runSpeedSample(bytes)
    diagnostics.speed = sample.value
  } finally {
    loading.value = false
    inflight = false
  }
}

onMounted(() => run(DEFAULT_BYTES))
</script>

<template>
  <Panel :icon="Gauge" title="网络速度测试" tip-key="speed">
    <div class="speed">
      <p class="speed__meter" :data-state="loading ? 'loading' : sample?.status">
        <template v-if="loading">测速中…</template>
        <template v-else-if="sample?.status === 'ok'">
          <strong class="accent">{{ sample.mbps }}</strong>
          <Tip class="label" tip-key="mbps">Mbps</Tip>
        </template>
        <span v-else class="fail-text">测速失败</span>
      </p>
      <ul v-if="!loading && sample?.status === 'ok'" class="kv-list">
        <li class="kv-row">
          <span class="label">样本</span>
          <span>{{ formatSampleSize(sample.bytes) }}</span>
        </li>
        <li class="kv-row">
          <span class="label">耗时</span>
          <span>{{ sample.durationMs }} ms</span>
        </li>
      </ul>
      <div class="speed__actions">
        <button class="btn btn--primary" type="button" :disabled="loading" @click="run(DEFAULT_BYTES)">
          重新测速
        </button>
        <button
          class="btn btn--reveal"
          type="button"
          :disabled="loading"
          @click="run(LARGE_BYTES)"
        >
          测速 100MiB
        </button>
      </div>
      <nav class="speed-links">
        <a
          v-for="item in externalTests"
          :key="item.href"
          :href="item.href"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            class="speed-links__icon"
            :src="linkIcon(item)"
            alt=""
            width="16"
            height="16"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            @error="hideBrokenFavicon"
          >
          {{ item.name }}
        </a>
      </nav>
    </div>
  </Panel>
</template>
