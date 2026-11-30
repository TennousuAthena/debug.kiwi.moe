import type { DomainProbe } from '../types'

const DOMAINS: Array<{ name: string; url: string; region: '国内' | '国际' }> = [
  { name: '必应', url: 'https://www.bing.com', region: '国际' },
  { name: 'Bilibili', url: 'https://www.bilibili.com', region: '国内' },
  { name: '微信', url: 'https://weixin.qq.com', region: '国内' },
  { name: '淘宝', url: 'https://www.taobao.com', region: '国内' },
  { name: 'GitHub', url: 'https://github.com', region: '国际' },
  { name: 'jsDelivr', url: 'https://cdn.jsdelivr.net', region: '国际' },
  { name: 'Cloudflare', url: 'https://www.cloudflare.com', region: '国际' },
  { name: 'YouTube', url: 'https://www.youtube.com', region: '国际' },
]

function probeViaImage(url: string): Promise<{ ok: boolean; rtt: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    const started = performance.now()
    const timer = window.setTimeout(() => {
      img.src = ''
      resolve({ ok: false, rtt: Math.round(performance.now() - started) })
    }, 8000)

    img.onload = () => {
      clearTimeout(timer)
      resolve({ ok: true, rtt: Math.round(performance.now() - started) })
    }
    img.onerror = () => {
      clearTimeout(timer)
      const rtt = Math.round(performance.now() - started)
      resolve({ ok: rtt < 7500, rtt })
    }
    img.src = `${url.replace(/\/$/, '')}/favicon.ico?_=${Date.now()}`
  })
}

async function probeViaFetch(url: string): Promise<{ ok: boolean; rtt: number }> {
  const started = performance.now()
  try {
    // HEAD is enough to time the connection and avoids downloading the page.
    await fetch(url, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    return { ok: true, rtt: Math.round(performance.now() - started) }
  } catch {
    return { ok: false, rtt: Math.round(performance.now() - started) }
  }
}

async function probeDomain(
  item: (typeof DOMAINS)[number],
): Promise<DomainProbe> {
  const fetchResult = await probeViaFetch(item.url)
  if (fetchResult.ok) {
    return {
      name: item.name,
      url: item.url,
      region: item.region,
      status: 'ok',
      rtt: fetchResult.rtt,
      message: `${fetchResult.rtt}ms`,
    }
  }

  const imgResult = await probeViaImage(item.url)
  if (imgResult.ok) {
    return {
      name: item.name,
      url: item.url,
      region: item.region,
      status: 'ok',
      rtt: imgResult.rtt,
      message: `${imgResult.rtt}ms`,
    }
  }

  return {
    name: item.name,
    url: item.url,
    region: item.region,
    status: 'fail',
    rtt: imgResult.rtt,
    message: '失败',
  }
}

export async function fetchDomainProbes(): Promise<DomainProbe[]> {
  return Promise.all(DOMAINS.map(probeDomain))
}
