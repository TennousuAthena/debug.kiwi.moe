<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { fetchDomainProbes } from '../services/connectivity'
import { diagnostics } from '../composables/diagnostics'
import type { DomainProbe } from '../types'

const rows = ref<DomainProbe[]>([])
const loading = ref(true)

/** Soft theme anchors: 0ms ok → 1000ms amber → 10000ms+ / fail danger */
const RTT_OK = [27, 138, 85] as const // #1b8a55
const RTT_MID = [196, 123, 26] as const // #c47b1a
const RTT_BAD = [196, 71, 71] as const // #c44747

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t)
}

function lerpRgb(from: readonly [number, number, number], to: readonly [number, number, number], t: number): string {
  return `rgb(${lerpChannel(from[0], to[0], t)}, ${lerpChannel(from[1], to[1], t)}, ${lerpChannel(from[2], to[2], t)})`
}

function rttColor(row: DomainProbe): string {
  if (row.status !== 'ok' || row.rtt == null) return `rgb(${RTT_BAD.join(', ')})`
  const ms = Math.max(0, row.rtt)
  if (ms >= 10000) return `rgb(${RTT_BAD.join(', ')})`
  if (ms <= 1000) return lerpRgb(RTT_OK, RTT_MID, ms / 1000)
  return lerpRgb(RTT_MID, RTT_BAD, (ms - 1000) / 9000)
}

function faviconUrl(url: string) {
  return `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=32`
}

function hideBrokenFavicon(event: Event) {
  const img = event.target as HTMLImageElement
  img.hidden = true
}

onMounted(async () => {
  rows.value = await fetchDomainProbes()
  diagnostics.domains = rows.value
  loading.value = false
})
</script>

<template>
  <Panel title="域名连接测试" tip-key="domainTest">
    <div v-if="loading" class="domain-grid">
      <div v-for="n in 8" :key="n" class="skeleton-row domain-skel" />
    </div>
    <ul v-else class="domain-grid">
      <li
        v-for="row in rows"
        :key="row.url"
        class="domain-chip"
        :data-state="row.status"
      >
        <span class="domain-chip__name">
          <img
            class="domain-chip__favicon"
            :src="faviconUrl(row.url)"
            alt=""
            width="14"
            height="14"
            loading="lazy"
            decoding="async"
            @error="hideBrokenFavicon"
          >
          <span class="domain-chip__name-text">{{ row.name }}</span>
        </span>
        <Tip
          class="domain-chip__region"
          :tip-key="row.region === '国内' ? 'regionCn' : 'regionIntl'"
        >
          {{ row.region }}
        </Tip>
        <Tip class="domain-chip__rtt" tip-key="rtt">
          <span :style="{ color: rttColor(row) }">
            <template v-if="row.status === 'ok'">{{ row.rtt }}ms</template>
            <template v-else>失败</template>
          </span>
        </Tip>
      </li>
    </ul>
  </Panel>
</template>
