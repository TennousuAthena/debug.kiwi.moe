<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { DEFAULT_BYTES, LARGE_BYTES, runSpeedSample } from '../services/speedtest'
import { diagnostics } from '../composables/diagnostics'
import { faviconUrl } from '../utils/favicon'
import type { SpeedSample } from '../types'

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
  <Panel title="网络速度测试" tip-key="speed">
    <div class="speed">
      <div class="speed__meter" :data-state="loading ? 'loading' : sample?.status">
        <template v-if="loading">测速中…</template>
        <template v-else-if="sample?.status === 'ok'">
          <span class="speed__value">{{ sample.mbps }}</span>
          <Tip class="speed__unit" tip-key="mbps">Mbps</Tip>
        </template>
        <template v-else>测速失败</template>
      </div>
      <p v-if="!loading && sample?.status === 'ok'" class="muted">
        下载 {{ formatSampleSize(sample.bytes) }} · 耗时 {{ sample.durationMs }} ms
      </p>
      <div class="speed__actions">
        <button class="btn" type="button" :disabled="loading" @click="run(DEFAULT_BYTES)">
          重新测速
        </button>
        <button
          class="btn btn--tool"
          type="button"
          :disabled="loading"
          @click="run(LARGE_BYTES)"
        >
          测速 100MiB
        </button>
      </div>
      <div class="speed-links">
        <span class="speed-links__label">更多测速：</span>
        <a
          v-for="item in externalTests"
          :key="item.href"
          class="speed-links__item"
          :href="item.href"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            class="speed-links__icon"
            :src="linkIcon(item)"
            alt=""
            width="14"
            height="14"
            loading="lazy"
            decoding="async"
            @error="hideBrokenFavicon"
          >
          {{ item.name }}
        </a>
      </div>
    </div>
  </Panel>
</template>
