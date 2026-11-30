<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Link8 } from 'reicon-vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { fetchDomainProbes } from '../services/connectivity'
import { diagnostics } from '../composables/diagnostics'
import type { DomainProbe } from '../types'

const rows = ref<DomainProbe[]>([])
const loading = ref(true)

// Icons are bundled under public/site-icons so showing them costs no Function call.
function siteIcon(url: string) {
  return `/site-icons/${new URL(url).hostname}.png`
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
  <Panel :icon="Link8" title="域名连接测试" tip-key="domainTest">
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
            :src="siteIcon(row.url)"
            alt=""
            width="16"
            height="16"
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
          <span :class="{ 'fail-text': row.status !== 'ok' }">
            <template v-if="row.status === 'ok'">{{ row.rtt }}ms</template>
            <template v-else>失败</template>
          </span>
        </Tip>
      </li>
    </ul>
  </Panel>
</template>
