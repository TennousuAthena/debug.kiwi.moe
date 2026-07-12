/**
 * Aggregate multi-provider IP lookups server-side (avoids browser CORS limits).
 * Available on Cloudflare Pages; Vite mirrors this in local middleware.
 */
export async function onRequest(): Promise<Response> {
  const providers = await Promise.all([
    lookupIpip(),
    lookupMyIpLa(),
    lookupCloudflare(),
    lookupIpInfo(),
  ])

  return json(providers)
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    },
  })
}

type Provider = {
  name: string
  region: '国内' | '国际'
  status: 'ok' | 'fail'
  ip: string | null
  detail: string
  rawSource?: string
}

async function fetchText(url: string, init?: RequestInit) {
  const res = await fetch(url, { cache: 'no-store', ...init })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

function join(parts: Array<string | undefined | null>) {
  return parts.filter(Boolean).join(' ')
}

async function lookupIpip(): Promise<Provider> {
  const base: Provider = {
    name: 'iP138.com',
    region: '国内',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const text = await fetchText('https://myip.ipip.net', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    const ip = text.match(/(\d{1,3}(?:\.\d{1,3}){3})/)?.[1] || null
    const loc =
      text.match(/来自于：\s*(.+)/)?.[1]?.replace(/\s+/g, ' ').trim() || '未知位置'
    if (!ip) return base
    return { ...base, status: 'ok', ip, detail: loc, rawSource: 'myip.ipip.net' }
  } catch {
    return base
  }
}

async function lookupMyIpLa(): Promise<Provider> {
  const base: Provider = {
    name: 'IP.cn 查询网',
    region: '国内',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const data = await fetchJson<{
      ip: string
      location?: { country_name?: string; province?: string; city?: string }
    }>('https://api.myip.la/cn?json')
    if (!data.ip) return base
    let isp = ''
    try {
      const sb = await fetchJson<{ isp?: string; organization?: string }>(
        'https://api.ip.sb/geoip',
      )
      isp = (sb.organization || sb.isp || '').replace(/Broadband.*/i, '').trim()
    } catch {
      // ignore
    }
    return {
      ...base,
      status: 'ok',
      ip: data.ip,
      detail: join([
        data.location?.country_name,
        data.location?.province,
        data.location?.city,
        isp || null,
      ]),
      rawSource: 'api.myip.la',
    }
  } catch {
    return base
  }
}

async function lookupCloudflare(): Promise<Provider> {
  const base: Provider = {
    name: 'Cloudflare',
    region: '国际',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const text = await fetchText('https://www.cloudflare.com/cdn-cgi/trace')
    const map = Object.fromEntries(
      text
        .trim()
        .split('\n')
        .map((line) => line.split('='))
        .filter((p) => p.length >= 2)
        .map(([k, ...rest]) => [k, rest.join('=')]),
    )
    if (!map.ip) return base
    let detail = map.loc || ''
    try {
      const info = await fetchJson<{
        country?: string
        city?: string
        region?: string
        org?: string
      }>('https://ipinfo.io/json')
      detail = join([info.country, info.city || info.region, info.org])
    } catch {
      // keep loc
    }
    return {
      ...base,
      status: 'ok',
      ip: map.ip,
      detail,
      rawSource: 'cloudflare.com/cdn-cgi/trace',
    }
  } catch {
    return base
  }
}

async function lookupIpInfo(): Promise<Provider> {
  const base: Provider = {
    name: 'IPinfo.io',
    region: '国际',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const data = await fetchJson<{
      ip: string
      country?: string
      city?: string
      region?: string
      org?: string
    }>('https://ipinfo.io/json')
    if (!data.ip) return base
    return {
      ...base,
      status: 'ok',
      ip: data.ip,
      detail: join([data.country, data.city || data.region, data.org]),
      rawSource: 'ipinfo.io',
    }
  } catch {
    return base
  }
}
