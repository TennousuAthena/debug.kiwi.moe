import type { DualStackIp, IpExit, IpProviderResult } from '../types'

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

/** Canonical form, so the same IPv6 address reported in different notations is one exit. */
function normalizeIp(ip: string): string {
  if (!ip.includes(':')) return ip
  const [head, tail = ''] = ip.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const fill = ip.includes('::') ? Math.max(0, 8 - left.length - right.length) : 0
  const groups = [...left, ...Array<string>(fill).fill('0'), ...right].map(
    (g) => g.replace(/^0+(?=.)/, ''),
  )
  let bestStart = -1
  let bestLen = 1
  for (let i = 0; i < groups.length; ) {
    if (groups[i] !== '0') {
      i += 1
      continue
    }
    let j = i
    while (j < groups.length && groups[j] === '0') j += 1
    if (j - i > bestLen) {
      bestStart = i
      bestLen = j - i
    }
    i = j
  }
  if (bestStart < 0) return groups.join(':')
  return `${groups.slice(0, bestStart).join(':')}::${groups.slice(bestStart + bestLen).join(':')}`
}

function probeName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^\[|\]$/g, '')
  } catch {
    return url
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

type IpFamily = DualStackIp['family']

/**
 * Dual-stack summary for the main IP panel.
 * Every probe is kept, not just the fastest: networks with policy routing or
 * load-balanced uplinks leave through different addresses per destination, so
 * each distinct address is reported as its own exit. `onUpdate` fires as
 * probes and geo lookups land.
 */
export async function fetchDualStackIp(
  onUpdate?: (rows: DualStackIp[]) => void,
): Promise<DualStackIp[]> {
  const found: Record<IpFamily, Map<string, IpExit>> = { IPv4: new Map(), IPv6: new Map() }
  const done: Record<IpFamily, boolean> = { IPv4: false, IPv6: false }
  const geoJobs: Promise<void>[] = []

  const snapshot = (): DualStackIp[] =>
    (['IPv4', 'IPv6'] as const).map((family) => {
      // Stable sort: most-observed address first, ties keep discovery order.
      const exits = [...found[family].values()]
        .map((exit) => ({ ...exit, sources: [...exit.sources] }))
        .sort((x, y) => y.sources.length - x.sources.length)
      if (exits.length) {
        return {
          family,
          status: 'ok',
          ip: exits[0].ip,
          location: exits[0].location,
          message: '',
          exits,
        }
      }
      return {
        family,
        status: done[family] ? 'fail' : 'loading',
        ip: null,
        location: '',
        message: done[family] ? '未开启' : '检测中…',
        exits,
      }
    })
  const emit = () => onUpdate?.(snapshot())

  const probe = async (
    family: IpFamily,
    urls: string[],
    validate: (ip: string) => boolean,
  ) => {
    await Promise.allSettled(
      urls.map(async (url) => {
        const ip = normalizeIp(await fetchIpFromUrl(url, 8000))
        if (!validate(ip)) return
        const source = probeName(url)
        const known = found[family].get(ip)
        if (known) {
          if (!known.sources.includes(source)) known.sources.push(source)
        } else {
          const exit: IpExit = { ip, location: '', sources: [source] }
          found[family].set(ip, exit)
          geoJobs.push(
            lookupGeoForIp(ip).then((location) => {
              exit.location = location
              emit()
            }),
          )
        }
        emit()
      }),
    )
    done[family] = true
    emit()
  }

  emit()
  await Promise.all([
    probe('IPv4', IPV4_ENDPOINTS, isIPv4),
    probe('IPv6', IPV6_ENDPOINTS, isIPv6),
  ])
  await Promise.all(geoJobs)
  return snapshot()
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
