<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Panel from './Panel.vue'
import Tip from './Tip.vue'
import DetailModal from './DetailModal.vue'
import { fetchDnsEgress, summarizeDnsEgress } from '../services/dns'
import { diagnostics } from '../composables/diagnostics'
import { MODAL_HASH, useHashModal } from '../composables/hashModal'
import type { DnsEgressRecord, DnsEgressSummary } from '../types'

type SourceTokenKind = 'cn' | 'intl' | 'service'

interface SourceToken {
  kind: SourceTokenKind
  label: string
}

function parseDnsSource(source: string): SourceToken[] {
  if (source.startsWith('国内国际')) {
    const rest = source.slice('国内国际'.length)
    return [
      { kind: 'cn', label: '国内' },
      { kind: 'intl', label: '国际' },
      ...(rest ? [{ kind: 'service' as const, label: rest }] : []),
    ]
  }
  if (source.startsWith('国内')) {
    const rest = source.slice('国内'.length)
    return [
      { kind: 'cn', label: '国内' },
      ...(rest ? [{ kind: 'service' as const, label: rest }] : []),
    ]
  }
  if (source.startsWith('国际')) {
    const rest = source.slice('国际'.length)
    return [
      { kind: 'intl', label: '国际' },
      ...(rest ? [{ kind: 'service' as const, label: rest }] : []),
    ]
  }
  return [{ kind: 'service', label: source }]
}

const rows = ref<DnsEgressRecord[]>([])
const summary = ref<DnsEgressSummary[]>([])
const loading = ref(true)
const { open: showDetail, openModal, closeModal } = useHashModal(MODAL_HASH.dns)

const hasAny = computed(() => rows.value.some((r) => r.status === 'ok'))

onMounted(async () => {
  loading.value = true
  rows.value = await fetchDnsEgress()
  summary.value = summarizeDnsEgress(rows.value)
  loading.value = false
})

watch(
  rows,
  (v) => {
    diagnostics.dns = v
  },
  { deep: true, immediate: true },
)
</script>

<template>
  <Panel title="DNS 出口查询" tip-key="dns">
    <template #action>
      <button
        class="btn btn--icon"
        type="button"
        title="更多 DNS 出口信息"
        aria-label="更多 DNS 出口信息"
        @click="openModal"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2a10 10 0 1 0 .001 20.001A10 10 0 0 0 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"
          />
        </svg>
      </button>
    </template>

    <p class="lead">
      你的
      <Tip tip-key="dns">DNS 出口</Tip>
      为
    </p>

    <div v-if="loading" class="skeleton-list">
      <div class="skeleton-row" />
      <div class="skeleton-row" />
    </div>

    <ul v-else class="kv-list">
      <li
        v-for="item in summary"
        :key="item.region"
        class="kv-row ip-row"
        :data-state="item.status"
        :class="{ 'ip-row--off': item.status !== 'ok' }"
      >
        <Tip
          class="ip-family"
          :tip-key="item.region === '内地' ? 'dnsCn' : 'dnsIntl'"
        >
          {{ item.region }}
        </Tip>
        <div v-if="item.status === 'ok' && item.ip" class="ip-main">
          <code class="ip">{{ item.ip }}</code>
          <span class="loc">
            <span v-if="item.flag" class="dns-flag" aria-hidden="true">{{ item.flag }}</span>
            {{ item.geo }}
          </span>
        </div>
        <div v-else class="ip-main">
          <span class="ip-off">
            <Tip :tip-key="item.region === '内地' ? 'dnsCn' : 'dnsIntl'">
              {{ item.message || '未检测到' }}
            </Tip>
          </span>
          <span class="loc loc--off">{{ item.geo }}</span>
        </div>
      </li>
    </ul>
  </Panel>

  <DetailModal
    :open="showDetail"
    title="DNS 出口详细信息"
    wide
    @close="closeModal"
  >
    <p v-if="loading" class="muted">检测中…</p>
    <p v-else-if="!hasAny" class="fail-text">未检测到 DNS 出口信息</p>
    <div v-else class="stun-table-wrap">
      <table class="stun-table dns-detail-table">
        <thead>
          <tr>
            <th>DNS 出口 IP</th>
            <th>Geolocation</th>
            <th>来源</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, idx) in rows" :key="`${row.source}-${row.ip}-${idx}`">
            <td>
              <code class="ip">{{ row.ip }}</code>
            </td>
            <td>
              <span v-if="row.flag" class="stun-flag" aria-hidden="true">{{ row.flag }}</span>
              {{ row.geo }}
            </td>
            <td>
              <Tip tip-key="dnsSource" class="source-badges">
                <span
                  v-for="(token, tIdx) in parseDnsSource(row.source)"
                  :key="`${token.kind}-${token.label}-${tIdx}`"
                  class="source-badge"
                  :class="{
                    'source-badge--cn': token.kind === 'cn',
                    'source-badge--intl': token.kind === 'intl',
                  }"
                >{{ token.label }}</span>
              </Tip>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </DetailModal>
</template>
