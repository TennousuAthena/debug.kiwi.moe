<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { CircleInfo, Global } from 'reicon-vue'
import Panel from './Panel.vue'
import UiIcon from './UiIcon.vue'
import Tip from './Tip.vue'
import DetailModal from './DetailModal.vue'
import { fetchDualStackIp, fetchIpProviders } from '../services/ip'
import { fetchStunProbes } from '../services/webrtc-ip'
import { diagnostics } from '../composables/diagnostics'
import { MODAL_HASH, useHashModal } from '../composables/hashModal'
import type { DualStackIp, IpProviderResult, StunProbeResult } from '../types'

const dual = ref<DualStackIp[]>([])
const providers = ref<IpProviderResult[]>([])
const stunRows = ref<StunProbeResult[]>([])
const loading = ref(true)
const detailLoading = ref(false)
const stunLoading = ref(false)
const error = ref('')
const { open: showDetail, openModal, closeModal } = useHashModal(MODAL_HASH.ip)
let detailLoaded = false

onMounted(async () => {
  try {
    dual.value = await fetchDualStackIp()
    diagnostics.ip = dual.value
    if (!dual.value.length) error.value = '未能获取 IP 信息'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '获取失败'
  } finally {
    loading.value = false
  }
})

async function loadDetail() {
  if (detailLoaded) return
  detailLoaded = true
  detailLoading.value = true
  stunLoading.value = true
  try {
    providers.value = await fetchIpProviders()
  } finally {
    detailLoading.value = false
  }
  try {
    await fetchStunProbes((rows) => {
      stunRows.value = rows
    })
  } finally {
    stunLoading.value = false
  }
}

function openDetail() {
  openModal()
}

watch(showDetail, (open) => {
  if (open) void loadDetail()
}, { immediate: true })
</script>

<template>
  <Panel :icon="Global" title="IP 相关信息" tip-key="ip">
    <template #action>
      <button
        class="btn btn--icon btn--reveal"
        type="button"
        title="更多 IP 信息"
        aria-label="更多 IP 信息"
        @click="openDetail"
      >
        <UiIcon :icon="CircleInfo" />
      </button>
    </template>


    <div v-if="loading" class="skeleton-list">
      <div class="skeleton-row" /><div class="skeleton-row" />
    </div>

    <p v-else-if="error" class="fail-text">{{ error }}</p>

    <ul v-else class="kv-list">
      <li
        v-for="item in dual"
        :key="item.family"
        class="kv-row ip-row"
        :data-state="item.status"
        :class="{ 'ip-row--off': item.status !== 'ok' }"
      >
        <Tip
          class="ip-family"
          :tip-key="item.family === 'IPv4' ? 'ipv4' : 'ipv6'"
        >
          {{ item.family }}
        </Tip>
        <div v-if="item.status === 'ok' && item.ip" class="ip-main">
          <code class="ip" :class="{ 'ip--v6': item.family === 'IPv6' }">{{ item.ip }}</code>
          <span class="loc">{{ item.location || '未知位置' }}</span>
        </div>
        <div v-else class="ip-main">
          <span class="ip-off">
            <Tip :tip-key="item.family === 'IPv4' ? 'ipv4' : 'ipv6'">
              {{ item.message || '未开启' }}
            </Tip>
          </span>
        </div>
      </li>
    </ul>
  </Panel>

  <DetailModal
    :open="showDetail"
    title="IP 详细信息"
    wide
    @close="closeModal"
  >
    <section class="detail-block">
      <h4>多源 HTTP 查询</h4>
      <div v-if="detailLoading" class="skeleton-list">
        <div v-for="n in 4" :key="n" class="skeleton-row" />
      </div>
      <div v-else class="provider-grid">
        <article
          v-for="item in providers"
          :key="item.name"
          class="provider-card"
          :data-state="item.status"
        >
          <div class="provider-card__head">
            <strong>{{ item.name }}</strong>
            <span class="provider-card__region">{{ item.region }}</span>
          </div>
          <template v-if="item.status === 'ok'">
            <p class="provider-card__label">IP:</p>
            <code class="ip">{{ item.ip }}</code>
            <p class="provider-card__detail">{{ item.detail }}</p>
          </template>
          <p v-else class="fail-text">获取失败</p>
        </article>
      </div>
    </section>

    <section class="detail-block">
      <h4>
        <Tip tip-key="webrtcIp">WebRTC (UDP) IP 查询</Tip>
      </h4>
      <div class="stun-table-wrap" tabindex="0">
        <table class="stun-table dns-detail-table">
          <thead>
            <tr>
              <th>STUN Server</th>
              <th></th>
              <th>IP</th>
              <th>Geolocation</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!stunRows.length && stunLoading">
              <td colspan="4" class="muted">正在通过 STUN 探测…</td>
            </tr>
            <tr v-for="row in stunRows" :key="row.host" :data-state="row.status">
              <td>
                <div class="stun-host">{{ row.host }}</div>
                <div class="stun-label">{{ row.label }}</div>
              </td>
              <td class="stun-country">
                <template v-if="row.status === 'ok'">
                  <span class="stun-flag" aria-hidden="true">{{ row.flag }}</span>
                  <span>{{ row.country }}</span>
                </template>
                <span v-else-if="row.status === 'loading'" class="muted">…</span>
                <span v-else class="fail-text">—</span>
              </td>
              <td>
                <code v-if="row.ip" class="ip">{{ row.ip }}</code>
                <span v-else-if="row.status === 'loading'" class="muted">检测中</span>
                <span v-else class="fail-text">失败</span>
              </td>
              <td>
                <span v-if="row.status === 'ok'">{{ row.geo }}</span>
                <span v-else-if="row.status === 'loading'" class="muted">检测中…</span>
                <span v-else class="fail-text">获取失败</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </DetailModal>
</template>
