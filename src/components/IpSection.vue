<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import { detailIpUrl, fetchIpInfo } from '../services/ip'
import type { IpRecord } from '../types'

const records = ref<IpRecord[]>([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    records.value = await fetchIpInfo()
    if (!records.value.length) error.value = '未能获取 IP 信息'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '获取失败'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <Panel title="IP 相关信息">
    <p class="lead">你的 IP 地址为</p>

    <div v-if="loading" class="skeleton-list">
      <div class="skeleton-row" /><div class="skeleton-row" />
    </div>

    <p v-else-if="error" class="fail-text">{{ error }}</p>

    <ul v-else class="kv-list">
      <li v-for="(item, idx) in records" :key="idx" class="kv-row">
        <code class="ip">{{ item.ip }}</code>
        <span class="loc">{{ item.location || '未知位置' }}</span>
        <span class="src">{{ item.source }}</span>
      </li>
    </ul>

    <p class="foot-link">
      获取详细 IP 信息请前往
      <a
        :href="detailIpUrl(records[0]?.ip)"
        target="_blank"
        rel="noopener noreferrer"
      >ipinfo.io</a>
    </p>
  </Panel>
</template>
