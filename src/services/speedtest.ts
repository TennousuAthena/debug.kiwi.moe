import type { SpeedSample } from '../types'

/** Measure download throughput via Cloudflare's public speed endpoint. */
export async function runSpeedSample(bytes = 2_000_000): Promise<SpeedSample> {
  const url = `https://speed.cloudflare.com/__down?bytes=${bytes}`
  const started = performance.now()
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) {
      return { mbps: null, status: 'fail', bytes: 0, durationMs: Math.round(performance.now() - started) }
    }
    const buf = await res.arrayBuffer()
    const durationMs = performance.now() - started
    const mbps = (buf.byteLength * 8) / (durationMs / 1000) / 1_000_000
    return {
      mbps: Number(mbps.toFixed(2)),
      status: 'ok',
      bytes: buf.byteLength,
      durationMs: Math.round(durationMs),
    }
  } catch {
    return {
      mbps: null,
      status: 'fail',
      bytes: 0,
      durationMs: Math.round(performance.now() - started),
    }
  }
}
