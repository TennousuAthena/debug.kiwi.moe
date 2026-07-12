import type { BrowserDetailInfo, BrowserInfo } from '../types'

function detectOS(ua: string): string {
  if (/Windows NT 10/.test(ua)) return 'Windows 10/11'
  if (/Windows NT 6\.3/.test(ua)) return 'Windows 8.1'
  if (/Windows NT 6\.1/.test(ua)) return 'Windows 7'
  if (/Macintosh|Mac OS X/.test(ua)) {
    const m = ua.match(/Mac OS X ([\d_]+)/)
    if (m) return `macOS ${m[1].replace(/_/g, '.')}`
    return 'macOS'
  }
  {
    const m = ua.match(/Android ([\d.]+)/)
    if (m) return `Android ${m[1]}`
  }
  if (/iPhone|iPad/.test(ua)) {
    const m = ua.match(/OS ([\d_]+)/)
    return m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS'
  }
  if (/Linux/.test(ua)) return 'Linux'
  return 'Unknown'
}

function chromeMajor(ua: string): string | null {
  const m = ua.match(/Chrome\/([\d.]+)/) || ua.match(/CriOS\/([\d.]+)/)
  return m ? m[1].split('.')[0] : null
}

function brandMajor(
  brands: Array<{ brand: string; version: string }>,
  name: string,
): string | null {
  const hit = brands.find((b) => b.brand.toLowerCase() === name.toLowerCase())
  return hit ? hit.version.split('.')[0] : null
}

/** Detect browser variants (Brave/Edge/Opera/…) beyond plain Chrome UA. */
async function detectBrowser(ua: string): Promise<string> {
  const nav = navigator as Navigator & {
    brave?: { isBrave?: () => Promise<boolean> }
    userAgentData?: { brands?: Array<{ brand: string; version: string }> }
  }

  // 1) User-Agent Client Hints brands (Brave, Edge, etc.)
  const brands = nav.userAgentData?.brands
  if (brands?.length) {
    const preferred = [
      'Brave',
      'Microsoft Edge',
      'Opera',
      'Vivaldi',
      'Arc',
      'Google Chrome',
      'Chromium',
    ]
    for (const name of preferred) {
      const ver = brandMajor(brands, name)
      if (!ver) continue
      if (name === 'Microsoft Edge') return `Edge ${ver}`
      if (name === 'Google Chrome') return `Chrome ${ver}`
      return `${name} ${ver}`
    }
  }

  // 2) Brave official JS API (UA looks like Chrome)
  if (typeof nav.brave?.isBrave === 'function') {
    try {
      if (await nav.brave.isBrave()) {
        const ver = chromeMajor(ua)
        return ver ? `Brave ${ver}` : 'Brave'
      }
    } catch {
      // continue
    }
  } else if (nav.brave) {
    const ver = chromeMajor(ua)
    return ver ? `Brave ${ver}` : 'Brave'
  }

  // 3) Classic UA tokens (order matters: variants before Chrome)
  let m: RegExpMatchArray | null
  if ((m = ua.match(/Edg(?:A|iOS)?\/([\d.]+)/))) return `Edge ${m[1].split('.')[0]}`
  if ((m = ua.match(/OPR\/([\d.]+)/)) || (m = ua.match(/Opera\/([\d.]+)/))) {
    return `Opera ${m[1].split('.')[0]}`
  }
  if ((m = ua.match(/Vivaldi\/([\d.]+)/))) return `Vivaldi ${m[1].split('.')[0]}`
  if (/Arc\//.test(ua) || /\bArc\b/.test(ua)) {
    const ver = chromeMajor(ua)
    return ver ? `Arc ${ver}` : 'Arc'
  }
  if ((m = ua.match(/YaBrowser\/([\d.]+)/))) return `Yandex ${m[1].split('.')[0]}`
  if ((m = ua.match(/SamsungBrowser\/([\d.]+)/))) return `Samsung Internet ${m[1].split('.')[0]}`
  if ((m = ua.match(/QQBrowser\/([\d.]+)/))) return `QQ Browser ${m[1].split('.')[0]}`
  if ((m = ua.match(/UCBrowser\/([\d.]+)/))) return `UC Browser ${m[1].split('.')[0]}`
  if ((m = ua.match(/SogouMobileBrowser\/([\d.]+)/)) || (m = ua.match(/SE 2\.X MetaSr/))) {
    return m?.[1] ? `Sogou ${m[1].split('.')[0]}` : 'Sogou'
  }
  if ((m = ua.match(/MicroMessenger\/([\d.]+)/))) return `WeChat ${m[1].split('.')[0]}`
  if ((m = ua.match(/Firefox\/([\d.]+)/)) || (m = ua.match(/FxiOS\/([\d.]+)/))) {
    return `Firefox ${m[1].split('.')[0]}`
  }
  if ((m = ua.match(/Chrome\/([\d.]+)/)) || (m = ua.match(/CriOS\/([\d.]+)/))) {
    return `Chrome ${m[1].split('.')[0]}`
  }
  if ((m = ua.match(/Version\/([\d.]+).*Safari/)) || (m = ua.match(/Safari\/([\d.]+)/))) {
    return `Safari ${m[1].split('.')[0]}`
  }
  return 'Unknown'
}

function detectWebP(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return canvas.toDataURL('image/webp').startsWith('data:image/webp')
  } catch {
    return false
  }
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
  return '未安装'
}

function detectServiceWorker(): string {
  if (!('serviceWorker' in navigator)) return '不支持'
  if (!window.isSecureContext) return '支持（需 HTTPS 环境）'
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
  return {
    os: detectOS(ua),
    browser: await detectBrowser(ua),
    userAgent: ua,
    cookie: navigator.cookieEnabled,
    javascript: '开启 (1.5)',
    localStorage: detectLocalStorage(),
    flash: detectFlash(),
    webp: detectWebP(),
    webgl: detectWebGL(),
    webrtc: detectWebRTC(),
    wasm: detectWasm(),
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
    serviceWorker: detectServiceWorker(),
    connection: detectConnection(),
    doNotTrack: navigator.doNotTrack || '未设置',
  }
}
