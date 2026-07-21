<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import DetailModal from './DetailModal.vue'
import CapabilityStatus from './CapabilityStatus.vue'
import BrandLabel from './BrandLabel.vue'
import {
  collectBrowserDetail,
  collectBrowserInfo,
  formatIsoTimestamp,
  formatLocalTimestamp,
} from '../services/browser'
import {
  collectFingerprint,
  extractComponentImages,
  formatComponentForDisplay,
  type FingerprintInfo,
} from '../services/fingerprint'
import { diagnostics } from '../composables/diagnostics'
import { MODAL_HASH, useHashModal } from '../composables/hashModal'
import { capabilityLevel } from '../utils/capability'
import type { BrowserDetailInfo, BrowserInfo } from '../types'
import type { TipKey } from '../data/tips'

const info = ref<BrowserInfo | null>(null)
const detail = ref<BrowserDetailInfo | null>(null)
const fingerprint = ref<FingerprintInfo | null>(null)
const fingerprintError = ref('')
const fingerprintLoading = ref(false)
const { open: showDetail, openModal, closeModal } = useHashModal(MODAL_HASH.browser)
const entropyOpen = ref(false)
let clockTimer: number | null = null

const detailRows: Array<{ label: string; key: keyof BrowserDetailInfo; tipKey?: TipKey }> = [
  { label: '操作系统', key: 'os', tipKey: 'os' },
  { label: '平台', key: 'platform', tipKey: 'platform' },
  { label: '浏览器', key: 'browser', tipKey: 'browser' },
  { label: 'Vendor', key: 'vendor', tipKey: 'vendor' },
  { label: 'User-Agent', key: 'userAgent', tipKey: 'ua' },
  { label: '系统语言', key: 'language', tipKey: 'language' },
  { label: '语言列表', key: 'languages', tipKey: 'languages' },
  { label: '时区', key: 'timezone', tipKey: 'timezone' },
  { label: '时区偏移', key: 'timezoneOffset', tipKey: 'timezoneOffset' },
  { label: '本地时间', key: 'timestamp', tipKey: 'timestamp' },
  { label: '时间戳 (ISO)', key: 'timestampISO', tipKey: 'timestampISO' },
  { label: '屏幕分辨率', key: 'screen', tipKey: 'screen' },
  { label: '视口大小', key: 'viewport', tipKey: 'viewport' },
  { label: '色深', key: 'colorDepth', tipKey: 'colorDepth' },
  { label: '设备像素比', key: 'devicePixelRatio', tipKey: 'devicePixelRatio' },
  { label: 'CPU 逻辑核心', key: 'hardwareConcurrency', tipKey: 'hardwareConcurrency' },
  { label: '设备内存', key: 'deviceMemory', tipKey: 'deviceMemory' },
  { label: '触控点数', key: 'maxTouchPoints', tipKey: 'maxTouchPoints' },
  { label: '网络状态', key: 'online', tipKey: 'online' },
  { label: '网络连接', key: 'connection', tipKey: 'connection' },
  { label: 'Cookie', key: 'cookieEnabled', tipKey: 'cookie' },
  { label: 'Javascript', key: 'javascript', tipKey: 'javascript' },
  { label: 'localStorage', key: 'localStorage', tipKey: 'localStorage' },
  { label: 'Flash', key: 'flash', tipKey: 'flash' },
  { label: 'ActiveX', key: 'activeX', tipKey: 'activeX' },
  { label: 'WebP', key: 'webp', tipKey: 'webp' },
  { label: 'WebGL', key: 'webgl', tipKey: 'webgl' },
  { label: 'WebRTC', key: 'webrtc', tipKey: 'webrtc' },
  { label: 'WASM', key: 'wasm', tipKey: 'wasm' },
  { label: 'Service Worker', key: 'serviceWorker', tipKey: 'serviceWorker' },
  { label: 'PDF 查看器', key: 'pdfViewer', tipKey: 'pdfViewer' },
  { label: 'Do Not Track', key: 'doNotTrack', tipKey: 'doNotTrack' },
  { label: 'GPU 名称', key: 'gpu', tipKey: 'gpu' },
]

const entropyEntries = computed(() => {
  if (!fingerprint.value) return []
  return Object.entries(fingerprint.value.components).map(([name, component]) => {
    const images = extractComponentImages(component)
    return {
      name,
      duration: component.duration,
      images,
      text: formatComponentForDisplay(component, images),
    }
  })
})

function tickClock() {
  if (!detail.value) return
  const now = new Date()
  detail.value.timestamp = formatLocalTimestamp(now)
  detail.value.timestampISO = formatIsoTimestamp(now)
}

function startClock() {
  stopClock()
  tickClock()
  clockTimer = window.setInterval(tickClock, 50)
}

function stopClock() {
  if (clockTimer != null) {
    window.clearInterval(clockTimer)
    clockTimer = null
  }
}

onMounted(async () => {
  info.value = await collectBrowserInfo()
  diagnostics.browser = info.value
})

onUnmounted(stopClock)

watch(showDetail, (open) => {
  if (open) {
    void loadDetail()
    startClock()
  } else {
    stopClock()
  }
}, { immediate: true })

async function loadDetail() {
  entropyOpen.value = false
  fingerprintError.value = ''
  fingerprintLoading.value = true
  detail.value = await collectBrowserDetail()
  try {
    fingerprint.value = await collectFingerprint()
    diagnostics.visitorId = fingerprint.value.visitorId
  } catch (err) {
    fingerprint.value = null
    fingerprintError.value = err instanceof Error ? err.message : 'FingerprintJS 采集失败'
    diagnostics.visitorId = null
  } finally {
    fingerprintLoading.value = false
  }
}

function openDetail() {
  openModal()
}

function displayValue(key: keyof BrowserDetailInfo): string {
  if (!detail.value) return '—'
  const value = detail.value[key]
  if (typeof value === 'boolean') {
    if (key === 'cookie' || key === 'localStorage') return value ? '开启' : '关闭'
    if (key === 'webp') return value ? '支持' : '不支持'
    return value ? '是' : '否'
  }
  return String(value)
}

function isCapabilityValue(text: string): boolean {
  return capabilityLevel(text) != null
}
</script>

<template>
  <Panel title="浏览器相关信息">
    <template #action>
      <button
        class="btn btn--icon"
        type="button"
        title="更多浏览器信息"
        aria-label="更多浏览器信息"
        @click="openDetail"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2a10 10 0 1 0 .001 20.001A10 10 0 0 0 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"
          />
        </svg>
      </button>
    </template>

    <ul v-if="info" class="kv-list browser-grid">
      <li class="kv-row">
        <Tip class="label" tip-key="os">操作系统</Tip>
        <BrandLabel kind="os" :label="info.os" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="browser">浏览器</Tip>
        <BrandLabel kind="browser" :label="info.browser" />
      </li>
      <li class="kv-row ua-row">
        <Tip class="label" tip-key="ua">User-Agent</Tip>
        <span class="ua">{{ info.userAgent }}</span>
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="cookie">Cookie</Tip>
        <CapabilityStatus :text="info.cookie ? '开启' : '关闭'" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="javascript">Javascript</Tip>
        <CapabilityStatus :text="info.javascript" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="localStorage">localStorage</Tip>
        <CapabilityStatus :text="info.localStorage ? '开启' : '关闭'" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="webp">WebP</Tip>
        <CapabilityStatus :text="info.webp ? '支持' : '不支持'" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="webgl">WebGL</Tip>
        <CapabilityStatus :text="info.webgl" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="webrtc">WebRTC</Tip>
        <CapabilityStatus :text="info.webrtc" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="wasm">WASM</Tip>
        <CapabilityStatus :text="info.wasm" />
      </li>
      <li class="kv-row">
        <Tip class="label" tip-key="serviceWorker">Service Worker</Tip>
        <CapabilityStatus :text="info.serviceWorker" />
      </li>
      <li class="kv-row gpu-row">
        <Tip class="label" tip-key="gpu">GPU 名称</Tip>
        <span>{{ info.gpu }}</span>
      </li>
    </ul>
  </Panel>

  <DetailModal
    :open="showDetail"
    title="浏览器详细信息"
    wide
    @close="closeModal"
  >
    <ul v-if="detail" class="kv-list detail-list">
      <li v-for="row in detailRows" :key="row.key" class="kv-row detail-row">
        <Tip v-if="row.tipKey" class="label" :tip-key="row.tipKey">{{ row.label }}</Tip>
        <span v-else class="label">{{ row.label }}</span>
        <BrandLabel
          v-if="row.key === 'os' || row.key === 'browser'"
          :kind="row.key"
          :label="displayValue(row.key)"
        />
        <CapabilityStatus
          v-else-if="isCapabilityValue(displayValue(row.key))"
          :text="displayValue(row.key)"
        />
        <span
          v-else
          :class="{ ua: row.key === 'userAgent', mono: row.key === 'timestamp' || row.key === 'timestampISO' }"
        >
          {{ displayValue(row.key) }}
        </span>
      </li>
    </ul>

    <section class="fp-block">
      <h3 class="fp-block__title">FingerprintJS</h3>
      <ul class="kv-list detail-list">
        <li class="kv-row detail-row">
          <Tip class="label" tip-key="visitorId">Visitor identifier</Tip>
          <span v-if="fingerprintLoading" class="muted">采集中…</span>
          <span v-else-if="fingerprintError" class="fail-text">{{ fingerprintError }}</span>
          <span v-else-if="fingerprint" class="fp-visitor-wrap">
            <img
              class="fp-identicon"
              :src="fingerprint.visitorAvatar"
              :alt="`Identicon for ${fingerprint.visitorId}`"
              width="28"
              height="28"
            />
            <span class="mono fp-visitor" :style="{ color: fingerprint.visitorColor }">{{
              fingerprint.visitorId
            }}</span>
          </span>
          <span v-else class="muted">—</span>
        </li>
        <li v-if="fingerprint" class="kv-row detail-row">
          <Tip class="label" tip-key="fingerprintConfidence">Confidence</Tip>
          <span class="mono">{{ fingerprint.confidenceScore.toFixed(2) }} · v{{ fingerprint.version }}</span>
        </li>
      </ul>

      <details
        v-if="fingerprint"
        class="fp-entropy"
        :open="entropyOpen"
        @toggle="entropyOpen = ($event.target as HTMLDetailsElement).open"
      >
        <summary>
          <Tip tip-key="entropy">Entropy components</Tip>
          <span class="fp-entropy__count">{{ entropyEntries.length }}</span>
        </summary>
        <div class="fp-entropy__body">
          <details
            v-for="entry in entropyEntries"
            :key="entry.name"
            class="fp-component"
          >
            <summary>
              <span class="fp-component__name">{{ entry.name }}</span>
              <span class="fp-component__ms">{{ entry.duration }} ms</span>
            </summary>
            <div v-if="entry.images.length" class="fp-component__images">
              <figure
                v-for="img in entry.images"
                :key="img.key"
                class="fp-component__figure"
              >
                <figcaption class="fp-component__caption">{{ img.key }}</figcaption>
                <img
                  class="fp-component__img"
                  :src="img.src"
                  :alt="`${entry.name} ${img.key}`"
                />
              </figure>
            </div>
            <pre class="fp-component__json">{{ entry.text }}</pre>
          </details>
        </div>
      </details>
      <p v-else-if="fingerprintLoading" class="muted fp-entropy-skel">正在加载 Entropy components…</p>
    </section>
  </DetailModal>
</template>
