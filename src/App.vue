<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { toPng } from 'html-to-image'
import IpSection from './components/IpSection.vue'
import DnsSection from './components/DnsSection.vue'
import WarpSection from './components/WarpSection.vue'
import ThreatSection from './components/ThreatSection.vue'
import BrowserSection from './components/BrowserSection.vue'
import PopSection from './components/PopSection.vue'
import DomainSection from './components/DomainSection.vue'
import SpeedSection from './components/SpeedSection.vue'
import { formatDiagnosticsReport } from './composables/diagnostics'
import { useTheme } from './composables/theme'

const year = computed(() => new Date().getFullYear())
const pageRef = ref<HTMLElement | null>(null)
const previewRef = ref<HTMLTextAreaElement | null>(null)
const toast = ref('')
const busy = ref<'shot' | 'copy' | null>(null)
const confirmAction = ref<'shot' | 'copy' | null>(null)
const reportPreview = ref('')

const { preference, resolved, meta: themeMeta, cycleTheme } = useTheme()

const confirmMeta = computed(() => ({
  shot: {
    title: '导出截图前请确认',
    body: '截图会包含 IP 地址、地理位置、浏览器指纹与网络探测结果等敏感信息。请注意隐私保护，勿随意分享给不可信对象。',
    confirm: '保存截图',
  },
  copy: {
    title: '复制诊断信息前请确认',
    body: '以下预览包含 IP 地址、地理位置、浏览器指纹与网络探测结果等敏感信息。请注意隐私保护，勿粘贴到公开场合。',
    confirm: '确认复制',
  },
}))

function showToast(message: string) {
  toast.value = message
  window.setTimeout(() => {
    if (toast.value === message) toast.value = ''
  }, 2200)
}

async function openConfirm(action: 'shot' | 'copy') {
  if (busy.value) return
  confirmAction.value = action
  if (action === 'copy') {
    reportPreview.value = formatDiagnosticsReport()
    await nextTick()
    previewRef.value?.focus()
    previewRef.value?.select()
  } else {
    reportPreview.value = ''
  }
}

function closeConfirm() {
  if (busy.value) return
  confirmAction.value = null
  reportPreview.value = ''
}

function onConfirmKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeConfirm()
  }
}

watch(confirmAction, (action) => {
  if (action) {
    window.addEventListener('keydown', onConfirmKeydown)
  } else {
    window.removeEventListener('keydown', onConfirmKeydown)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onConfirmKeydown)
})

async function proceedConfirm() {
  const action = confirmAction.value
  if (!action) return
  if (action === 'shot') {
    confirmAction.value = null
    await captureScreenshot()
    return
  }
  await copyDiagnostics()
}

async function copyDiagnostics() {
  busy.value = 'copy'
  try {
    const text = reportPreview.value || formatDiagnosticsReport()
    reportPreview.value = text
    await nextTick()
    const el = previewRef.value
    if (el) {
      el.focus()
      el.select()
    }

    try {
      await navigator.clipboard.writeText(text)
    } catch {
      if (!el || !document.execCommand('copy')) {
        throw new Error('clipboard unavailable')
      }
    }

    showToast('诊断信息已复制')
    confirmAction.value = null
    reportPreview.value = ''
  } catch {
    showToast('复制失败，请检查剪贴板权限')
  } finally {
    busy.value = null
  }
}

async function captureScreenshot() {
  if (!pageRef.value) return
  busy.value = 'shot'

  const source = pageRef.value
  const prevX = window.scrollX
  const prevY = window.scrollY
  window.scrollTo(0, 0)
  source.classList.add('is-capturing')
  await nextTick()
  try {
    await document.fonts?.ready
  } catch {
    // ignore font readiness failures
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })

  // Clone at viewport origin to avoid margin:auto / transform offset bugs in html-to-image.
  const width = Math.max(1, source.scrollWidth)
  const height = Math.max(1, source.scrollHeight)
  const clone = source.cloneNode(true) as HTMLElement
  clone.classList.add('is-capturing', 'no-capture-host')
  // Drop chrome / teleported UI and cross-origin images (favicons) that break html-to-image.
  clone.querySelectorAll('.no-capture').forEach((el) => el.remove())
  clone.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || ''
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.remove()
    }
  })
  Object.assign(clone.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    right: 'auto',
    bottom: 'auto',
    margin: '0',
    width: `${width}px`,
    height: `${height}px`,
    transform: 'none',
    zIndex: '-1',
    pointerEvents: 'none',
    opacity: '1',
  })
  document.body.appendChild(clone)

  const shotBg =
    getComputedStyle(document.documentElement).getPropertyValue('--bg0').trim() ||
    (resolved.value === 'dark' ? '#0f1714' : '#f3f7f4')

  // Keep canvas under common browser dimension limits (~16384px).
  const maxEdge = 8192
  let ratio = Math.min(window.devicePixelRatio || 1, 2)
  if (width * ratio > maxEdge) ratio = maxEdge / width
  if (height * ratio > maxEdge) ratio = Math.min(ratio, maxEdge / height)
  ratio = Math.max(0.5, ratio)

  try {
    const dataUrl = await toPng(clone, {
      cacheBust: true,
      pixelRatio: ratio,
      backgroundColor: shotBg,
      width,
      height,
      canvasWidth: Math.floor(width * ratio),
      canvasHeight: Math.floor(height * ratio),
      style: {
        margin: '0',
        transform: 'none',
        left: '0',
        top: '0',
      },
      filter: (node) => {
        if (!(node instanceof Element)) return true
        if (node instanceof HTMLElement && node.classList.contains('no-capture')) return false
        if (node instanceof HTMLImageElement) {
          const src = node.getAttribute('src') || ''
          return src.startsWith('data:') || src.startsWith('blob:') || src === ''
        }
        return true
      },
    })
    const link = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    link.download = `kiwi-debug-${stamp}.png`
    link.href = dataUrl
    link.click()
    showToast('截图已保存')
  } catch (err) {
    console.error('screenshot failed', err)
    showToast('截图失败，请重试')
  } finally {
    clone.remove()
    source.classList.remove('is-capturing')
    window.scrollTo(prevX, prevY)
    busy.value = null
  }
}
</script>

<template>
  <div ref="pageRef" class="page">
    <div class="aurora" aria-hidden="true" />

    <header class="hero">
      <div class="hero__top">
        <div class="hero__titles">
          <p class="brand">debug.kiwi.moe</p>
          <h1>Kiwi 网络诊断与调试</h1>
        </div>
        <div class="hero__actions no-capture">
          <button
            class="btn btn--icon"
            type="button"
            :title="themeMeta.title"
            :aria-label="themeMeta.title"
            @click="cycleTheme"
          >
            <!-- system: half sun / half moon (follow OS) -->
            <svg v-if="preference === 'system'" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M10.8 4.15A8.5 8.5 0 0 0 4.2 12a8.5 8.5 0 0 0 6.6 7.85 10 10 0 0 1-1.7.15C4.6 20 1 16.4 1 12S4.6 4 9.1 4c.6 0 1.15.05 1.7.15zM12 7a5 5 0 0 1 0 10V7zm7.5 4.25H22v1.5h-2.5v-1.5zm-1.22-5.07 1.77-1.77 1.06 1.06-1.77 1.77-1.06-1.06zm0 11.64 1.06-1.06 1.77 1.77-1.06 1.06-1.77-1.77zM12.75 2H14.25v3.5h-1.5V2zm0 16.5H14.25V22h-1.5v-3.5z"
              />
            </svg>
            <!-- light: sun -->
            <svg v-else-if="preference === 'light'" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-5h1.5v3.5H12V2zm0 16.5h1.5V22H12v-3.5zM2 12h3.5v1.5H2V12zm16.5 0H22v1.5h-3.5V12zM4.93 4.93l2.47 2.47-1.06 1.06L3.87 6l1.06-1.07zm12.73 12.73 2.47 2.47-1.06 1.06-2.47-2.47 1.06-1.06zM19.07 4.93 20.13 6l-2.47 2.47-1.06-1.06 2.47-2.48zM6.34 17.66l1.06 1.06-2.47 2.47L3.87 20.13l2.47-2.47z"
              />
            </svg>
            <!-- dark: moon -->
            <svg v-else viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12.1 2a9.9 9.9 0 0 0-1.1.06 10 10 0 1 0 10.94 10.94A9.99 9.99 0 0 1 12.1 2zm0 18a8 8 0 0 1-7.87-9.55A9.97 9.97 0 0 0 14.65 19.9 8 8 0 0 1 12.1 20z"
              />
            </svg>
          </button>
          <button
            class="btn btn--icon"
            type="button"
            title="一键截图"
            aria-label="一键截图"
            :disabled="busy !== null"
            @click="openConfirm('shot')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M9 3 7.17 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.17L15 3H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-2.2A2.8 2.8 0 1 0 12 10a2.8 2.8 0 0 0 0 5.8z"
              />
            </svg>
          </button>
          <button
            class="btn btn--icon"
            type="button"
            title="一键复制诊断信息"
            aria-label="一键复制诊断信息"
            :disabled="busy !== null"
            @click="openConfirm('copy')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M16 1H4a2 2 0 0 0-2 2v12h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"
              />
            </svg>
          </button>
        </div>
      </div>
      <p class="hero__tag">IP · DNS 出口 · 浏览器与连通性，一次看清当前网络状态</p>
    </header>

    <main class="stack">
      <section class="overview">
        <div class="split overview__net">
          <IpSection />
          <DnsSection />
        </div>
        <BrowserSection />
      </section>

      <div class="split">
        <WarpSection />
        <ThreatSection />
      </div>
      <PopSection />
      <DomainSection />
      <SpeedSection />
    </main>

    <footer class="footer">
      <p>Copyright © {{ year }} Kiwi Net</p>
    </footer>

    <div v-if="toast" class="toast no-capture" role="status">{{ toast }}</div>

    <div
      v-if="confirmAction"
      class="modal-backdrop no-capture"
      role="presentation"
      @click.self="closeConfirm"
    >
      <div
        class="modal"
        :class="{ 'modal--wide': confirmAction === 'copy' }"
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-title"
      >
        <h3 id="privacy-title">{{ confirmMeta[confirmAction].title }}</h3>
        <p>{{ confirmMeta[confirmAction].body }}</p>
        <textarea
          v-if="confirmAction === 'copy'"
          ref="previewRef"
          class="modal__preview"
          readonly
          :value="reportPreview"
          aria-label="诊断信息预览"
          @focus="($event.target as HTMLTextAreaElement).select()"
        />
        <div class="modal__actions">
          <button class="btn btn--ghost" type="button" @click="closeConfirm">取消</button>
          <button class="btn" type="button" @click="proceedConfirm">
            {{ confirmMeta[confirmAction].confirm }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
