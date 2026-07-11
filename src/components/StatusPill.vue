<script setup lang="ts">
import type { LoadState } from '../types'

defineProps<{
  state: LoadState
  okText?: string
  failText?: string
  loadingText?: string
}>()
</script>

<template>
  <span class="pill" :data-state="state">
    <template v-if="state === 'loading'">{{ loadingText || '检测中…' }}</template>
    <template v-else-if="state === 'ok'">{{ okText || '正常' }}</template>
    <template v-else-if="state === 'fail'">{{ failText || '获取失败' }}</template>
    <template v-else>—</template>
  </span>
</template>
