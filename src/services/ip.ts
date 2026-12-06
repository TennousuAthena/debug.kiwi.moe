import type { DualStackIp, IpExit } from '../types'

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

interface IpProbe {
  /** Resolves to the visitor's address and the label of the service that reported it. */
  run: () => Promise<{ ip: string; source: string }>
}

function urlProbe(url: string): IpProbe {
  let source = url
  try {
    source = new URL(url).hostname.replace(/^\[|\]$/g, '')
  } catch {
    // keep the raw URL as the label
  }
  return { run: async () => ({ ip: await fetchIpFromUrl(url, 8000), source }) }
}

/** Mainland view: ip138's per-year echo page (address in the title), with IPIP as a fallback. */
const mainlandProbe: IpProbe = {
  run: async () => {
    try {
      const html = await fetchText(`https://${new Date().getFullYear()}.ip138.com/`)
      const ip = html.match(/<title>[^<]*?([0-9a-f.:]{7,})\s*<\/title>/i)?.[1]
      if (ip && (isIPv4(ip) || isIPv6(ip))) return { ip, source: 'ip138.com' }
    } catch {
      // fall through to IPIP
    }
    // 当前 IP：x.x.x.x  来自于：泰国 曼谷   3bb.co.th
    const text = await fetchText('https://myip.ipip.net')
    const ip = text.match(/(\d{1,3}(?:\.\d{1,3}){3})/)?.[1]
    if (!ip) throw new Error('no ip in response')
    return { ip, source: 'myip.ipip.net' }
  },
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

/**
 * Echo services queried from the browser, so each one reports the address it
 * saw the visitor arrive from. The mix of IPv4-only, IPv6-only, dual-stack,
 * mainland and overseas hosts is what exposes destination-based routing.
 */
const IP_PROBES: IpProbe[] = [
  ...[
    'https://api4.ipify.org?format=json',
    'https://api.ipify.org?format=json',
    'https://ipv4.icanhazip.com',
    'https://v4.ident.me',
    'https://4.wsmdn.top',
    'https://api6.ipify.org?format=json',
    'https://ipv6.icanhazip.com',
    'https://v6.ident.me',
    'https://6.wsmdn.top',
    'https://api-ipv6.ip.sb/ip',
    // Force IPv6 via literal address (Cloudflare DNS anycast)
    'https://[2606:4700:4700::1111]/cdn-cgi/trace',
    'https://www.cloudflare.com/cdn-cgi/trace',
    'https://ipinfo.io/json',
    'https://api.myip.la/cn?json',
  ].map(urlProbe),
  mainlandProbe,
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

  emit()
  await Promise.allSettled(
    IP_PROBES.map(async ({ run }) => {
      const result = await run()
      const ip = normalizeIp(result.ip)
      const { source } = result
      const family: IpFamily | null = isIPv4(ip) ? 'IPv4' : isIPv6(ip) ? 'IPv6' : null
      if (!family) return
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
  done.IPv4 = true
  done.IPv6 = true
  emit()
  await Promise.all(geoJobs)
  return snapshot()
}

export function detailIpUrl(ip?: string): string {
  if (!ip) return 'https://ipinfo.io'
  return `https://ipinfo.io/${encodeURIComponent(ip)}`
}

export { parseCfTrace, fetchText, fetchJson, withTimeout }
