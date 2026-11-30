<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { toPng } from 'html-to-image'
import { Camera2, Computer, Copy3, Moon3, Sun4 } from 'reicon-vue'
import UiIcon from './components/UiIcon.vue'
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

const themeIcon = computed(() => ({ system: Computer, light: Sun4, dark: Moon3 })[preference.value])

const confirmMeta = {
  shot: { title: '截图包含 IP、位置与浏览器指纹', confirm: '保存截图' },
  copy: { title: '以下内容包含 IP、位置与浏览器指纹', confirm: '确认复制' },
}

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
  // The page's side margins come from centring, so the clone gets them as padding instead.
  const sidePad = 48
  const width = Math.max(1, source.scrollWidth) + sidePad * 2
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
    paddingLeft: `${sidePad}px`,
    paddingRight: `${sidePad}px`,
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
    (resolved.value === 'dark' ? '#000000' : '#ffffff')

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
    <header class="hero">
      <h1>Kiwi 网络诊断与调试</h1>
      <div class="hero__actions no-capture">
        <button
          class="btn btn--icon"
          type="button"
          :title="themeMeta.title"
          :aria-label="themeMeta.title"
          @click="cycleTheme"
        >
          <UiIcon :icon="themeIcon" />
        </button>
        <button
          class="btn btn--icon"
          type="button"
          title="一键截图"
          aria-label="一键截图"
          :disabled="busy !== null"
          @click="openConfirm('shot')"
        >
          <UiIcon :icon="Camera2" />
        </button>
        <button
          class="btn btn--icon"
          type="button"
          title="一键复制诊断信息"
          aria-label="一键复制诊断信息"
          :disabled="busy !== null"
          @click="openConfirm('copy')"
        >
          <UiIcon :icon="Copy3" />
        </button>
      </div>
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
