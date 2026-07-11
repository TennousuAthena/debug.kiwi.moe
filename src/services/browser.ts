import type { BrowserInfo } from '../types'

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

function detectBrowser(ua: string): string {
  let m: RegExpMatchArray | null
  if ((m = ua.match(/Edg\/([\d.]+)/))) return `Edge ${m[1].split('.')[0]}`
  if ((m = ua.match(/OPR\/([\d.]+)/))) return `Opera ${m[1].split('.')[0]}`
  if ((m = ua.match(/Chrome\/([\d.]+)/)) && !/Edg\//.test(ua)) {
    return `Chrome ${m[1].split('.')[0]}`
  }
  if ((m = ua.match(/Firefox\/([\d.]+)/))) return `Firefox ${m[1].split('.')[0]}`
  if ((m = ua.match(/Version\/([\d.]+).*Safari/))) return `Safari ${m[1].split('.')[0]}`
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

function detectFlash(): string {
  const plugins = Array.from(navigator.plugins || [])
  const flash = plugins.find((p) => /Shockwave Flash/i.test(p.name))
  if (flash) {
    const m = flash.description.match(/([\d.]+)/)
    return m ? m[1] : '已检测到'
  }
  return '未安装'
}

export function collectBrowserInfo(): BrowserInfo {
  const ua = navigator.userAgent
  return {
    os: detectOS(ua),
    browser: detectBrowser(ua),
    userAgent: ua,
    cookie: navigator.cookieEnabled,
    javascript: '开启 (1.5)',
    localStorage: detectLocalStorage(),
    flash: detectFlash(),
    webp: detectWebP(),
    webgl: detectWebGL(),
    webrtc: detectWebRTC(),
    gpu: detectGpu(),
  }
}
