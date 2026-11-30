import { UAParser } from 'ua-parser-js'
import type { BrowserDetailInfo, BrowserInfo } from '../types'

function formatNameVersion(name?: string, version?: string): string {
  if (!name) return 'Unknown'
  return version ? `${name} ${version}` : name
}

/**
 * Brave's UA looks like Chrome; prefer navigator.brave when the parser
 * (including Client Hints) still reports Chrome/Chromium.
 */
async function applyBraveOverride(
  name: string | undefined,
  major: string | undefined,
): Promise<{ name: string; major?: string }> {
  const nav = navigator as Navigator & {
    brave?: { isBrave?: () => Promise<boolean> }
  }

  const asBrave = (): { name: string; major?: string } => ({
    name: 'Brave',
    major: major || undefined,
  })

  if (typeof nav.brave?.isBrave === 'function') {
    try {
      if (await nav.brave.isBrave()) return asBrave()
    } catch {
      // fall through to parser result
    }
  } else if (nav.brave) {
    return asBrave()
  }

  return { name: name || 'Unknown', major }
}

/**
 * The UA string freezes the OS version (macOS 10.15.7, Windows 10), so ask
 * Client Hints for the real one where the browser offers them.
 */
async function osFromClientHints(): Promise<{ name: string; version?: string } | null> {
  const uaData = (
    navigator as Navigator & {
      userAgentData?: {
        getHighEntropyValues?: (
          hints: string[],
        ) => Promise<{ platform?: string; platformVersion?: string }>
      }
    }
  ).userAgentData
  if (typeof uaData?.getHighEntropyValues !== 'function') return null
  try {
    const { platform, platformVersion } = await uaData.getHighEntropyValues(['platformVersion'])
    if (!platform || !platformVersion) return null
    if (platform === 'Windows') {
      // Windows 11 reports platformVersion 13 and above; Windows 10 reports 1 to 10.
      const major = Number(platformVersion.split('.')[0])
      if (!Number.isFinite(major) || major < 1) return null
      return { name: 'Windows', version: major >= 13 ? '11' : '10' }
    }
    return { name: platform, version: platformVersion.replace(/_/g, '.').replace(/(\.0)+$/, '') }
  } catch {
    return null
  }
}

/** Unbranded Chromium sends a Chrome UA string; only its brand hints tell the two apart. */
function isUnbrandedChromium(): boolean {
  const brands = (
    navigator as Navigator & { userAgentData?: { brands?: Array<{ brand: string }> } }
  ).userAgentData?.brands
  if (!brands?.length) return false
  return (
    brands.some((b) => b.brand === 'Chromium') && !brands.some((b) => b.brand === 'Google Chrome')
  )
}

/** OS + browser labels via ua-parser-js, with the OS version from Client Hints when available. */
async function detectOsAndBrowser(): Promise<{ os: string; browser: string }> {
  const result = new UAParser(navigator.userAgent).getResult()
  const hinted = await osFromClientHints()

  const os = hinted
    ? formatNameVersion(hinted.name, hinted.version)
    : formatNameVersion(result.os.name === 'Mac OS' ? 'macOS' : result.os.name, result.os.version)
  const parsedName =
    result.browser.name === 'Chrome' && isUnbrandedChromium() ? 'Chromium' : result.browser.name
  const brave = await applyBraveOverride(parsedName, result.browser.major)
  const browser = formatNameVersion(brave.name, brave.major)

  return { os, browser }
}

/**
 * Detect WebP decode support via a 1×1 lossy WebP data URL.
 * Canvas toDataURL('image/webp') is unreliable on Safari (often returns PNG / empty).
 */
function detectWebP(): Promise<boolean> {
  // 1×1 lossy WebP (RIFF/WEBP VP8)
  const dataUrl =
    'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'

  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img.width > 0 && img.height > 0)
    img.onerror = () => resolve(false)
    img.src = dataUrl
  })
}

function detectLocalStorage(): boolean {
  try {
    const key = '__kiwi_debug__'
    localStorage.setItem(key, '1')
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

function detectGpu(): string {
  try {
    const canvas = document.createElement('canvas')
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null)
    if (!gl) return '未知'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    if (!ext) return '未知'
    return String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '未知')
  } catch {
    return '未知'
  }
}

function detectWebGL(): string {
  try {
    const canvas = document.createElement('canvas')
    const gl2 = canvas.getContext('webgl2')
    if (gl2) {
      const lose = (gl2 as WebGL2RenderingContext).getExtension('WEBGL_lose_context')
      lose?.loseContext()
      return '开启 (WebGL 2)'
    }
    const gl =
      canvas.getContext('webgl') ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null)
    if (gl) {
      const lose = gl.getExtension('WEBGL_lose_context')
      lose?.loseContext()
      return '开启 (WebGL 1)'
    }
    return '关闭'
  } catch {
    return '关闭'
  }
}

function detectWebRTC(): string {
  try {
    const PeerConnection =
      window.RTCPeerConnection ||
      (window as Window & { webkitRTCPeerConnection?: typeof RTCPeerConnection })
        .webkitRTCPeerConnection ||
      (window as Window & { mozRTCPeerConnection?: typeof RTCPeerConnection })
        .mozRTCPeerConnection

    if (!PeerConnection) return '关闭'

    const pc = new PeerConnection({ iceServers: [] })
    const hasDataChannel = typeof pc.createDataChannel === 'function'
    pc.close()

    if (!hasDataChannel) return '关闭'
    return '开启'
  } catch {
    return '关闭'
  }
}

function detectWasm(): string {
  try {
    if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') {
      return '不支持'
    }
    const bytes = Uint8Array.of(0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00)
    const module = new WebAssembly.Module(bytes)
    if (!(module instanceof WebAssembly.Module)) return '不支持'
    const instance = new WebAssembly.Instance(module)
    return instance instanceof WebAssembly.Instance ? '支持' : '不支持'
  } catch {
    return '不支持'
  }
}

function detectFlash(): string {
  const plugins = Array.from(navigator.plugins || [])
  const flash = plugins.find((p) => /Shockwave Flash/i.test(p.name))
  if (flash) {
    const m = flash.description.match(/([\d.]+)/)
    return m ? m[1] : '已检测到'
  }
  return '不支持'
}

/**
 * Safe ActiveX feature detection — never constructs ActiveXObject
 * (construction can throw or prompt in legacy IE).
 */
function detectActiveX(): string {
  try {
    const w = window as Window & { ActiveXObject?: unknown }
    if (typeof w.ActiveXObject !== 'undefined') return '支持'
    if ('ActiveXObject' in window) return '支持'
    // Modern Chromium / Safari / Firefox cannot host ActiveX
    return '不支持'
  } catch {
    return '未知'
  }
}

function detectServiceWorker(): string {
  if (!('serviceWorker' in navigator)) return '不支持'
  if (!window.isSecureContext) return '部分支持（需 HTTPS）'
  try {
    if (navigator.serviceWorker.controller) return '支持（已有控制页）'
    return '支持'
  } catch {
    return '支持'
  }
}

function detectConnection(): string {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean }
  }
  const c = nav.connection
  if (!c) return '未知'
  const parts = [
    c.effectiveType,
    typeof c.downlink === 'number' ? `${c.downlink} Mbps` : null,
    typeof c.rtt === 'number' ? `RTT ${c.rtt} ms` : null,
    c.saveData ? '省流开启' : null,
  ]
  return parts.filter(Boolean).join(' · ') || '未知'
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

/** Local datetime with millisecond precision (3 decimals). */
export function formatLocalTimestamp(date = new Date()): string {
  const ms = String(date.getMilliseconds()).padStart(3, '0')
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}.${ms}`
}

/** ISO-8601 timestamp with millisecond precision (3 decimals). */
export function formatIsoTimestamp(date = new Date()): string {
  return date.toISOString()
}

export async function collectBrowserInfo(): Promise<BrowserInfo> {
  const ua = navigator.userAgent
  const [{ os, browser }, webp] = await Promise.all([detectOsAndBrowser(), detectWebP()])
  return {
    os,
    browser,
    userAgent: ua,
    cookie: navigator.cookieEnabled,
    javascript: '开启 (1.5)',
    localStorage: detectLocalStorage(),
    webp,
    webgl: detectWebGL(),
    webrtc: detectWebRTC(),
    wasm: detectWasm(),
    serviceWorker: detectServiceWorker(),
    gpu: detectGpu(),
  }
}

export async function collectBrowserDetail(): Promise<BrowserDetailInfo> {
  const base = await collectBrowserInfo()
  const now = new Date()
  const offsetMin = -now.getTimezoneOffset()
  const sign = offsetMin >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMin)
  const offset = `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`

  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const pdf =
    'pdfViewerEnabled' in navigator
      ? (navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled
        ? '支持'
        : '不支持'
      : '未知'

  return {
    ...base,
    platform: navigator.platform || '未知',
    vendor: navigator.vendor || '未知',
    language: navigator.language || '未知',
    languages: Array.from(navigator.languages || []).join(', ') || navigator.language || '未知',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '未知',
    timezoneOffset: offset,
    timestamp: formatLocalTimestamp(now),
    timestampISO: formatIsoTimestamp(now),
    screen: `${screen.width} × ${screen.height}`,
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
    colorDepth: `${screen.colorDepth}-bit`,
    devicePixelRatio: String(window.devicePixelRatio || 1),
    hardwareConcurrency: navigator.hardwareConcurrency
      ? `${navigator.hardwareConcurrency} 核`
      : '未知',
    deviceMemory: typeof memory === 'number' ? `${memory} GB` : '未知',
    maxTouchPoints: String(navigator.maxTouchPoints ?? 0),
    online: navigator.onLine ? '在线' : '离线',
    cookieEnabled: navigator.cookieEnabled ? '开启' : '关闭',
    pdfViewer: pdf,
    flash: detectFlash(),
    activeX: detectActiveX(),
    connection: detectConnection(),
    doNotTrack: navigator.doNotTrack || '未设置',
  }
}
