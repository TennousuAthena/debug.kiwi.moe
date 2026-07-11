import type { PopProbe } from '../types'
import { parseCfTrace } from './ip'

const POP_TARGETS: Array<{ name: string; label: string; url: string }> = [
  {
    name: 'CF www',
    label: 'POP',
    url: 'https://www.cloudflare.com/cdn-cgi/trace',
  },
  {
    name: '1.1.1.1',
    label: 'POP',
    url: 'https://1.1.1.1/cdn-cgi/trace',
  },
  {
    name: 'CDNJS',
    label: 'CDN',
    url: 'https://cdnjs.cloudflare.com/cdn-cgi/trace',
  },
  {
    name: 'Speed',
    label: 'POP',
    url: 'https://speed.cloudflare.com/__down?bytes=10',
  },
]

async function probeOne(target: (typeof POP_TARGETS)[number]): Promise<PopProbe> {
  const started = performance.now()
  try {
    const res = await fetch(target.url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    const rtt = Math.round(performance.now() - started)
    if (!res.ok) {
      return {
        ...target,
        status: 'fail',
        pop: 'FAIL',
        rtt,
      }
    }

    const contentType = res.headers.get('content-type') || ''
    if (contentType.includes('text/plain') || target.url.includes('cdn-cgi/trace')) {
      const text = await res.text()
      const t = parseCfTrace(text)
      return {
        ...target,
        status: 'ok',
        pop: t.colo || 'OK',
        rtt,
      }
    }

    // binary/speed endpoint — use CF-RAY colo if present
    const ray = res.headers.get('cf-ray') || ''
    const colo = ray.includes('-') ? ray.split('-').pop() || 'OK' : 'OK'
    return {
      ...target,
      status: 'ok',
      pop: colo,
      rtt,
    }
  } catch {
    return {
      ...target,
      status: 'fail',
      pop: 'FAIL',
      rtt: Math.round(performance.now() - started),
    }
  }
}

export async function fetchPopProbes(): Promise<PopProbe[]> {
  return Promise.all(POP_TARGETS.map(probeOne))
}
