<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import StatusPill from './StatusPill.vue'
import { fetchDomainProbes } from '../services/connectivity'
import type { DomainProbe } from '../types'

const rows = ref<DomainProbe[]>([])
const loading = ref(true)

onMounted(async () => {
  rows.value = await fetchDomainProbes()
  loading.value = false
})
</script>

<template>
  <Panel title="域名连接测试">
    <div v-if="loading" class="skeleton-list">
      <div v-for="n in 6" :key="n" class="skeleton-row" />
    </div>
    <ul v-else class="kv-list domain-list">
      <li v-for="row in rows" :key="row.url" class="kv-row domain-row">
        <div class="domain-name">
          <span>{{ row.name }}</span>
          <a :href="row.url" target="_blank" rel="noopener noreferrer">{{ row.url }}</a>
        </div>
        <StatusPill
          :state="row.status"
          :ok-text="row.message"
          fail-text="连接失败"
        />
      </li>
    </ul>
  </Panel>
</template>
