<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import { fetchWarpInfo } from '../services/cloudflare'
import type { WarpInfo } from '../types'

const info = ref<WarpInfo | null>(null)
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    info.value = await fetchWarpInfo()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '获取失败'
  } finally {
    loading.value = false
  }
})

function yn(v: boolean) {
  return v ? '是' : '否'
}
</script>

<template>
  <Panel title="Cloudflare Warp">
    <div v-if="loading" class="skeleton-row" />
    <p v-else-if="error" class="fail-text">{{ error }}</p>
    <ul v-else-if="info" class="kv-list">
      <li class="kv-row">
        <span class="label">启用</span>
        <span>{{ yn(info.enabled) }}</span>
      </li>
      <li class="kv-row">
        <span class="label">Warp Plus</span>
        <span>{{ yn(info.plus) }}</span>
      </li>
      <li v-if="info.colo" class="kv-row">
        <span class="label">POP</span>
        <span>{{ info.colo }}</span>
      </li>
    </ul>
  </Panel>
</template>
