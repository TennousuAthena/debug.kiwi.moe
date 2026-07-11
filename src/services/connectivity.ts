import type { DomainProbe } from '../types'

const DOMAINS: Array<{ name: string; url: string }> = [
  { name: '百度', url: 'https://www.baidu.com' },
  { name: '网易', url: 'https://www.163.com' },
  { name: '腾讯', url: 'https://www.qq.com' },
  { name: '微博', url: 'https://weibo.com' },
  { name: '天猫', url: 'https://www.tmall.com' },
  { name: 'Bilibili', url: 'https://www.bilibili.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Telegram', url: 'https://www.telegram.org' },
  { name: 'Google', url: 'https://www.google.com' },
  { name: 'YouTube', url: 'https://www.youtube.com' },
  { name: 'Twitter', url: 'https://twitter.com' },
  { name: 'Facebook', url: 'https://www.facebook.com' },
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
      // Favicon 404/hotlink block still implies TCP/TLS reached the host.
      // Distinguish timeout (above) from quick error responses.
      const rtt = Math.round(performance.now() - started)
      resolve({ ok: rtt < 7500, rtt })
    }
    img.src = `${url}/favicon.ico?_=${Date.now()}`
  })
}

async function probeViaFetch(url: string): Promise<{ ok: boolean; rtt: number }> {
  const started = performance.now()
  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    return { ok: true, rtt: Math.round(performance.now() - started) }
  } catch {
    return { ok: false, rtt: Math.round(performance.now() - started) }
  }
}

async function probeDomain(item: { name: string; url: string }): Promise<DomainProbe> {
  const fetchResult = await probeViaFetch(item.url)
  if (fetchResult.ok) {
    return {
      name: item.name,
      url: item.url,
      status: 'ok',
      rtt: fetchResult.rtt,
      message: `连接成功 (${fetchResult.rtt} ms)`,
    }
  }

  const imgResult = await probeViaImage(item.url)
  if (imgResult.ok) {
    return {
      name: item.name,
      url: item.url,
      status: 'ok',
      rtt: imgResult.rtt,
      message: `连接成功 (${imgResult.rtt} ms)`,
    }
  }

  return {
    name: item.name,
    url: item.url,
    status: 'fail',
    rtt: imgResult.rtt,
    message: '连接失败',
  }
}

export async function fetchDomainProbes(): Promise<DomainProbe[]> {
  const out: DomainProbe[] = []
  const batchSize = 4
  for (let i = 0; i < DOMAINS.length; i += batchSize) {
    const chunk = DOMAINS.slice(i, i + batchSize)
    const part = await Promise.all(chunk.map(probeDomain))
    out.push(...part)
  }
  return out
}
