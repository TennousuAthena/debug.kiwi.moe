<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Cloud3 } from 'reicon-vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import { fetchWarpInfo } from '../services/cloudflare'
import { diagnostics } from '../composables/diagnostics'
import type { WarpInfo } from '../types'

const info = ref<WarpInfo | null>(null)
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    info.value = await fetchWarpInfo()
    diagnostics.warp = info.value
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
  <Panel :icon="Cloud3" title="Cloudflare Warp" tip-key="warp">
    <div v-if="loading" class="skeleton-row" />
    <p v-else-if="error" class="fail-text">{{ error }}</p>
    <ul v-else-if="info" class="kv-list">
      <li class="kv-row">
        <Tip class="label" tip-key="warp">启用</Tip>
        <span>{{ yn(info.enabled) }}</span>
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="warpPlus">Warp Plus</Tip>
        <span>{{ yn(info.plus) }}</span>
      </li>
      <li v-if="info.colo" class="kv-row">
        <Tip class="label" tip-key="pop">POP</Tip>
        <span>{{ info.colo }}</span>
      </li>
    </ul>
  </Panel>
</template>
