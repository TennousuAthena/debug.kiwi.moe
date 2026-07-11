<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Panel from './Panel.vue'
import { collectBrowserInfo } from '../services/browser'
import type { BrowserInfo } from '../types'

const info = ref<BrowserInfo | null>(null)

onMounted(() => {
  info.value = collectBrowserInfo()
})
</script>

<template>
  <Panel title="浏览器相关信息">
    <ul v-if="info" class="kv-list">
      <li class="kv-row"><span class="label">操作系统</span><span>{{ info.os }}</span></li>
      <li class="kv-row"><span class="label">浏览器</span><span>{{ info.browser }}</span></li>
      <li class="kv-row ua-row">
        <span class="label">User-Agent</span>
        <span class="ua">{{ info.userAgent }}</span>
      </li>
      <li class="kv-row">
        <span class="label">Cookie</span>
        <span>{{ info.cookie ? '开启' : '关闭' }}</span>
      </li>
      <li class="kv-row">
        <span class="label">Javascript</span>
        <span>{{ info.javascript }}</span>
      </li>
      <li class="kv-row">
        <span class="label">localStorage</span>
        <span>{{ info.localStorage ? '开启' : '关闭' }}</span>
      </li>
      <li class="kv-row"><span class="label">Flash</span><span>{{ info.flash }}</span></li>
      <li class="kv-row">
        <span class="label">WebP</span>
        <span>{{ info.webp ? '支持' : '不支持' }}</span>
      </li>
      <li class="kv-row">
        <span class="label">WebGL</span>
        <span>{{ info.webgl }}</span>
      </li>
      <li class="kv-row">
        <span class="label">WebRTC</span>
        <span>{{ info.webrtc }}</span>
      </li>
      <li class="kv-row">
        <span class="label">GPU 名称</span>
        <span>{{ info.gpu }}</span>
      </li>
    </ul>
  </Panel>
</template>
