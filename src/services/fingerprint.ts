import FingerprintJS from '@fingerprintjs/fingerprintjs'
import type { GetResult, UnknownComponents } from '@fingerprintjs/fingerprintjs'
import Identicon from 'identicon.js'

export type FingerprintInfo = {
  visitorId: string
  visitorAvatar: string
  /** Same foreground hue as the identicon, derived from the visitor hash. */
  visitorColor: string
  confidenceScore: number
  version: string
  components: UnknownComponents
  componentsText: string
}

export type EntropyImagePreview = {
  /** Field path, e.g. `geometry` or `value.text`. */
  key: string
  src: string
}

const IMAGE_DATA_URL_RE = /^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml)(;charset=[^;]+)?;base64,/i
/** PNG / JPEG magic bytes encoded as base64 (bare payloads without data: prefix). */
const PNG_BASE64_MAGIC = 'iVBORw0KGgo'
const JPEG_BASE64_MAGIC = '/9j/'
const FP_IMAGE_STATUS = new Set(['unsupported', 'skipped', 'unstable'])

/** Normalize a string into an <img> src if it looks like PNG/JPEG image data. */
export function toImageSrc(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed || FP_IMAGE_STATUS.has(trimmed)) return null
  if (IMAGE_DATA_URL_RE.test(trimmed)) return trimmed
  if (trimmed.startsWith(PNG_BASE64_MAGIC) && trimmed.length > 64) {
    return `data:image/png;base64,${trimmed}`
  }
  if (trimmed.startsWith(JPEG_BASE64_MAGIC) && trimmed.length > 64) {
    return `data:image/jpeg;base64,${trimmed}`
  }
  return null
}

function walkImages(value: unknown, path: string, out: EntropyImagePreview[]): void {
  if (typeof value === 'string') {
    const src = toImageSrc(value)
    if (src) out.push({ key: path || 'image', src })
    return
  }
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    value.forEach((item, i) => walkImages(item, path ? `${path}[${i}]` : `[${i}]`, out))
    return
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    walkImages(v, path ? `${path}.${k}` : k, out)
  }
}

/**
 * Collect renderable image previews from a FingerprintJS component payload
 * (canvas `geometry` / `text`, or any nested image data URL / bare base64).
 */
export function extractComponentImages(component: {
  value?: unknown
  error?: unknown
}): EntropyImagePreview[] {
  const out: EntropyImagePreview[] = []
  if ('value' in component) walkImages(component.value, '', out)
  // Prefer geometry before text when both exist (stable canvas fingerprint first).
  out.sort((a, b) => {
    const rank = (key: string) =>
      key === 'geometry' || key.endsWith('.geometry')
        ? 0
        : key === 'text' || key.endsWith('.text')
          ? 1
          : 2
    return rank(a.key) - rank(b.key) || a.key.localeCompare(b.key)
  })
  return out
}

/** JSON for the expand panel; long image payloads are abbreviated once previews exist. */
export function formatComponentForDisplay(
  component: { duration: number; value?: unknown; error?: unknown },
  images: EntropyImagePreview[],
): string {
  const payload: Record<string, unknown> = {}
  if ('value' in component) {
    payload.value = images.length ? abbreviateImages(component.value) : component.value
  }
  if ('error' in component) payload.error = stringifyFingerprintError(component.error)
  payload.duration = component.duration
  return JSON.stringify(payload, null, 2)
}

function abbreviateImages(value: unknown): unknown {
  if (typeof value === 'string') {
    return toImageSrc(value) ? `[image ${value.length} chars]` : value
  }
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(abbreviateImages)
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = abbreviateImages(v)
  }
  return out
}

function stringifyFingerprintError(error: unknown): string {
  if (error instanceof Error) return error.message
  try {
    return String(error)
  } catch {
    return 'unknown error'
  }
}

function normalizeHash(visitorId: string): string {
  return visitorId.replace(/[^0-9a-f]/gi, '').padEnd(32, '0').slice(0, 32)
}

/** GitHub-style identicon + matching CSS color from the visitor hash. */
export function visitorIdenticon(visitorId: string, size = 28): { avatar: string; color: string } {
  const icon = new Identicon(normalizeHash(visitorId), {
    size,
    format: 'svg',
    margin: 0.08,
    background: [247, 250, 248, 255],
  })
  const [r, g, b] = icon.foreground
  return {
    avatar: `data:image/svg+xml;base64,${icon.toString()}`,
    color: `rgb(${r}, ${g}, ${b})`,
  }
}

let cached: FingerprintInfo | null = null
let inflight: Promise<FingerprintInfo> | null = null

function toInfo(result: GetResult): FingerprintInfo {
  const { avatar, color } = visitorIdenticon(result.visitorId)
  return {
    visitorId: result.visitorId,
    visitorAvatar: avatar,
    visitorColor: color,
    confidenceScore: result.confidence.score,
    version: result.version,
    components: result.components,
    componentsText: FingerprintJS.componentsToDebugString(result.components),
  }
}

/** Collect open-source FingerprintJS visitor id + entropy components (cached). */
export async function collectFingerprint(force = false): Promise<FingerprintInfo> {
  if (!force && cached) return cached
  if (!force && inflight) return inflight

  inflight = (async () => {
    const agent = await FingerprintJS.load({ monitoring: false })
    const result = await agent.get()
    cached = toInfo(result)
    return cached
  })()

  try {
    return await inflight
  } finally {
    inflight = null
  }
}
