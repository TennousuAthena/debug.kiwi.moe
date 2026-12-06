import type { DualStackIp, IpProviderResult } from '../types'

function parseCfTrace(text: string): Record<string, string> {
  return Object.fromEntries(
    text
      .trim()
      .split('\n')
      .map((line) => line.split('='))
      .filter((parts) => parts.length >= 2)
      .map(([k, ...rest]) => [k, rest.join('=')]),
  )
}

async function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function fetchText(url: string): Promise<string> {
  const res = await withTimeout(fetch(url, { cache: 'no-store' }))
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await withTimeout(
    fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    }),
  )
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

function formatLocation(parts: Array<string | undefined | null>): string {
  return parts.filter(Boolean).join(' ')
}

/** Domestic view of the visitor: ip138's echo page, with IPIP as a fallback. */
async function fromIp138(): Promise<IpProviderResult> {
  const base: IpProviderResult = {
    name: 'iP138.com',
    region: '国内',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    // The echo page lives on a per-year host, e.g. 2026.ip138.com.
    const html = await fetchText(`https://${new Date().getFullYear()}.ip138.com/`)
    const ip = html.match(/<title>[^<]*?([0-9a-f.:]{7,})\s*<\/title>/i)?.[1]
    if (ip && (isIPv4(ip) || isIPv6(ip))) {
      const detail = html.match(/来自：\s*([^<]+)/)?.[1]?.replace(/\s+/g, ' ').trim()
      return { ...base, status: 'ok', ip, detail: detail || '未知位置', rawSource: 'ip138.com' }
    }
  } catch {
    // fall through to IPIP
  }
  try {
    // 当前 IP：x.x.x.x  来自于：泰国 曼谷   3bb.co.th
    const text = await fetchText('https://myip.ipip.net')
    const ip = text.match(/(\d{1,3}(?:\.\d{1,3}){3})/)?.[1]
    if (!ip) return base
    const detail = text.match(/来自于：\s*(.+)/)?.[1]?.replace(/\s+/g, ' ').trim()
    return { ...base, status: 'ok', ip, detail: detail || '未知位置', rawSource: 'myip.ipip.net' }
  } catch {
    return base
  }
}

/** Domestic Chinese labels via myip.la. */
async function fromMyIpLa(): Promise<IpProviderResult> {
  const base: IpProviderResult = {
    name: 'IP.cn 查询网',
    region: '国内',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const data = await fetchJson<{
      ip: string
      location?: {
        country_name?: string
        province?: string
        city?: string
      }
    }>('https://api.myip.la/cn?json')
    if (!data.ip) return base
    const loc = data.location
    const parts = [loc?.country_name, loc?.province, loc?.city].filter(Boolean)
    // Enrich ISP via ip.sb when possible
    let isp = ''
    try {
      const sb = await fetchJson<{ isp?: string; organization?: string }>(
        `https://api.ip.sb/geoip/${encodeURIComponent(data.ip)}`,
      )
      isp = sb.organization || sb.isp || ''
      if (isp) {
        // shorten like “3bb”
        const short = isp.replace(/Broadband.*/i, '').trim() || isp
        isp = short.length > 24 ? short.slice(0, 24) : short
      }
    } catch {
      // ignore
    }
    return {
      ...base,
      status: 'ok',
      ip: data.ip,
      detail: formatLocation([...parts, isp || null]),
      rawSource: 'api.myip.la',
    }
  } catch {
    return base
  }
}

async function fromCloudflareProvider(): Promise<IpProviderResult> {
  const base: IpProviderResult = {
    name: 'Cloudflare',
    region: '国际',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const text = await fetchText('https://www.cloudflare.com/cdn-cgi/trace')
    const t = parseCfTrace(text)
    if (!t.ip) return base

    let detail = t.loc || ''
    try {
      const info = await fetchJson<{
        city?: string
        region?: string
        country?: string
        org?: string
      }>(`https://ipinfo.io/${encodeURIComponent(t.ip)}/json`)
      detail = formatLocation([
        info.country,
        info.city || info.region,
        info.org,
      ])
    } catch {
      try {
        const sb = await fetchJson<{
          country_code?: string
          city?: string
          asn?: number
          asn_organization?: string
          organization?: string
        }>(`https://api.ip.sb/geoip/${encodeURIComponent(t.ip)}`)
        detail = formatLocation([
          sb.country_code,
          sb.city,
          sb.asn ? `AS${sb.asn}` : null,
          sb.asn_organization || sb.organization,
        ])
      } catch {
        detail = formatLocation([t.loc, t.colo])
      }
    }

    return {
      ...base,
      status: 'ok',
      ip: t.ip,
      detail,
      rawSource: 'cloudflare.com/cdn-cgi/trace',
    }
  } catch {
    return base
  }
}

async function fromIpInfoProvider(): Promise<IpProviderResult> {
  const base: IpProviderResult = {
    name: 'IPinfo.io',
    region: '国际',
    status: 'fail',
    ip: null,
    detail: '获取失败',
  }
  try {
    const data = await fetchJson<{
      ip: string
      city?: string
      region?: string
      country?: string
      org?: string
    }>('https://ipinfo.io/json')
    if (!data.ip) return base
    return {
      ...base,
      status: 'ok',
      ip: data.ip,
      detail: formatLocation([data.country, data.city || data.region, data.org]),
      rawSource: 'ipinfo.io',
    }
  } catch {
    return base
  }
}

function isIPv4(ip: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)
}

function isIPv6(ip: string): boolean {
  // Public IPv6 always contains ':' and must not be plain IPv4 / IPv4-mapped junk we treat as v4.
  if (!ip.includes(':') || isIPv4(ip)) return false
  // Reject IPv4-mapped IPv6 (::ffff:a.b.c.d) — that is not usable public IPv6 for our panel.
  if (/^::ffff:\d{1,3}(?:\.\d{1,3}){3}$/i.test(ip)) return false
  // Basic shape check: hex groups and optional compressed '::'
  return /^[0-9a-f:]+$/i.test(ip) && (ip.match(/:/g)?.length ?? 0) >= 2
}

function extractIpCandidate(text: string): string | null {
  const cleaned = text.trim().replace(/^"|"$/g, '')
  if (!cleaned) return null
  // Plain body is just the IP
  if (isIPv4(cleaned) || isIPv6(cleaned)) return cleaned
  // Cloudflare trace / key=value
  if (cleaned.includes('ip=')) {
    const trace = parseCfTrace(cleaned)
    if (trace.ip && (isIPv4(trace.ip) || isIPv6(trace.ip))) return trace.ip
  }
  // JSON {"ip":"..."}
  try {
    const data = JSON.parse(cleaned) as { ip?: string }
    if (data.ip && (isIPv4(data.ip) || isIPv6(data.ip))) return data.ip
  } catch {
    // ignore
  }
  return null
}

async function fetchIpFromUrl(url: string, timeoutMs = 7000): Promise<string> {
  const res = await fetch(url, {
    cache: 'no-store',
    mode: 'cors',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const text = await res.text()
  const ip = extractIpCandidate(text)
  if (!ip) throw new Error('no ip in response')
  return ip
}

/** Race several endpoints; first valid IP matching `validate` wins. */
async function raceIp(
  urls: string[],
  validate: (ip: string) => boolean,
  timeoutMs = 7000,
): Promise<string | null> {
  if (!urls.length) return null
  const probes = urls.map(async (url) => {
    const ip = await fetchIpFromUrl(url, timeoutMs)
    if (!validate(ip)) throw new Error('family mismatch')
    return ip
  })
  try {
    return await Promise.any(probes)
  } catch {
    return null
  }
}

async function lookupGeoForIp(ip: string): Promise<string> {
  try {
    const data = await fetchJson<{
      country?: string
      region?: string
      city?: string
      organization?: string
      isp?: string
    }>(`https://api.ip.sb/geoip/${encodeURIComponent(ip)}`)
    return formatLocation([data.country, data.region, data.city, data.organization || data.isp]) || '未知位置'
  } catch {
    // ignore
  }
  try {
    const data = await fetchJson<{
      success?: boolean
      country?: string
      region?: string
      city?: string
      connection?: { org?: string; isp?: string }
    }>(`https://ipwho.is/${encodeURIComponent(ip)}`)
    if (data.success !== false) {
      return (
        formatLocation([
          data.country,
          data.region,
          data.city,
          data.connection?.org || data.connection?.isp,
        ]) || '未知位置'
      )
    }
  } catch {
    // ignore
  }
  return '未知位置'
}

const IPV4_ENDPOINTS = [
  'https://api4.ipify.org?format=json',
  'https://api.ipify.org?format=json',
  'https://ipv4.icanhazip.com',
  'https://v4.ident.me',
  'https://4.wsmdn.top',
]

const IPV6_ENDPOINTS = [
  // IPv6-only (or IPv6-preferred) public probes — raced in parallel
  'https://api6.ipify.org?format=json',
  'https://api6.ipify.org',
  'https://ipv6.icanhazip.com',
  'https://v6.ident.me',
  'https://ipv6.ident.me',
  'https://6.wsmdn.top',
  'https://api-ipv6.ip.sb/ip',
  // Force IPv6 via literal address (Cloudflare DNS anycast)
  'https://[2606:4700:4700::1111]/cdn-cgi/trace',
]

/** Compact dual-stack summary for the main IP panel. */
export async function fetchDualStackIp(): Promise<DualStackIp[]> {
  const [v4raw, v6raw] = await Promise.all([
    raceIp(IPV4_ENDPOINTS, isIPv4, 8000),
    raceIp(IPV6_ENDPOINTS, isIPv6, 8000),
  ])

  const [v4geo, v6geo] = await Promise.all([
    v4raw ? lookupGeoForIp(v4raw) : Promise.resolve(''),
    v6raw ? lookupGeoForIp(v6raw) : Promise.resolve(''),
  ])

  const ipv4: DualStackIp = v4raw
    ? {
        family: 'IPv4',
        status: 'ok',
        ip: v4raw,
        location: v4geo || '未知位置',
        message: '',
      }
    : {
        family: 'IPv4',
        status: 'fail',
        ip: null,
        location: '',
        message: '未开启',
      }

  const ipv6: DualStackIp = v6raw
    ? {
        family: 'IPv6',
        status: 'ok',
        ip: v6raw,
        location: v6geo || '未知位置',
        message: '',
      }
    : {
        family: 'IPv6',
        status: 'fail',
        ip: null,
        location: '',
        message: '未开启',
      }

  return [ipv4, ipv6]
}

/**
 * Full multi-provider breakdown for the detail modal.
 * Queried from the browser so every provider sees the visitor's own address;
 * a server-side lookup would report the server's egress IP instead.
 */
export function fetchIpProviders(): Promise<IpProviderResult[]> {
  return Promise.all([
    fromIp138(),
    fromMyIpLa(),
    fromCloudflareProvider(),
    fromIpInfoProvider(),
  ])
}

export function detailIpUrl(ip?: string): string {
  if (!ip) return 'https://ipinfo.io'
  return `https://ipinfo.io/${encodeURIComponent(ip)}`
}

export { parseCfTrace, fetchText, fetchJson, withTimeout }
