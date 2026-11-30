import type { SpeedSample } from '../types'

const DEFAULT_BYTES = 2_000_000
const LARGE_BYTES = 104_857_600 // 100 MiB

/** Cache-bust so browsers/CDNs don't reuse a previous download body. */
function speedUrl(bytes: number): string {
  const nocache = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `https://speed.cloudflare.com/__down?bytes=${bytes}&nocache=${nocache}`
}

function timeoutForBytes(bytes: number): number {
  // ~2MB: 20s; 100MiB: allow slow links (e.g. ~5 Mbps ≈ 3 min)
  if (bytes >= LARGE_BYTES) return 180_000
  return 20_000
}

/** Measure download throughput via Cloudflare's public speed endpoint. */
export async function runSpeedSample(bytes = DEFAULT_BYTES): Promise<SpeedSample> {
  const requestedBytes = bytes
  const url = speedUrl(bytes)
  const started = performance.now()
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutForBytes(bytes)),
    })
    if (!res.ok) {
      return {
        mbps: null,
        status: 'fail',
        bytes: 0,
        requestedBytes,
        durationMs: Math.round(performance.now() - started),
      }
    }
    // Count bytes as they arrive instead of holding the whole body in memory.
    let received = 0
    const reader = res.body?.getReader()
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        received += value.byteLength
      }
    } else {
      received = (await res.arrayBuffer()).byteLength
    }
    const durationMs = performance.now() - started
    const mbps = (received * 8) / (durationMs / 1000) / 1_000_000
    return {
      mbps: Number(mbps.toFixed(2)),
      status: 'ok',
      bytes: received,
      requestedBytes,
      durationMs: Math.round(durationMs),
    }
  } catch {
    return {
      mbps: null,
      status: 'fail',
      bytes: 0,
      requestedBytes,
      durationMs: Math.round(performance.now() - started),
    }
  }
}

export { DEFAULT_BYTES, LARGE_BYTES }
