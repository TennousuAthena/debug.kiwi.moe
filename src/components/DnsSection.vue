<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import StatusPill from './StatusPill.vue'
import { fetchDnsInfo } from '../services/dns'
import type { DnsRecord } from '../types'

const rows = ref<DnsRecord[]>([])

onMounted(async () => {
  rows.value = [
    { label: '电信', resolver: '', status: 'loading', result: '' },
    { label: '联通', resolver: '', status: 'loading', result: '' },
    { label: '移动', resolver: '', status: 'loading', result: '' },
    { label: '海外', resolver: '', status: 'loading', result: '' },
  ]
  rows.value = await fetchDnsInfo()
})
</script>

<template>
  <Panel title="DNS 相关信息" subtitle="通过各运营商常用 DoH 解析 www.baidu.com">
    <ul class="kv-list">
      <li v-for="row in rows" :key="row.label" class="kv-row dns-row">
        <span class="label">{{ row.label }}</span>
        <StatusPill
          :state="row.status"
          :ok-text="row.result"
          fail-text="获取失败"
          loading-text="检测中…"
        />
        <span class="muted">{{ row.resolver }}</span>
      </li>
    </ul>
  </Panel>
</template>
