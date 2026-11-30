import type { DnsEgressRecord, DnsEgressSummary } from '../types'

type IpApiGeo = {
  ip?: string
  location?: {
    country_code?: string
    country?: string
    state?: string
    city?: string
  }
  company?: { name?: string }
  asn?: { org?: string; country?: string }
  datacenter?: { datacenter?: string }
}

const ALPHA = 'abcdefghijkmnopqrstuvwyz0123456789'

function countryFlag(code?: string): string {
  if (!code || code.length !== 2) return ''
  const cc = code.toUpperCase()
  return String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0)))
}

function randomToken(len: number): string {
  const bytes = new Uint8Array(len)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const b of bytes) out += ALPHA[b % ALPHA.length]
  return out
}

function joinGeo(parts: Array<string | undefined | null>): string {
  const out: string[] = []
  for (const part of parts) {
    const text = (part || '').trim()
    if (!text) continue
    if (out.some((prev) => prev.toLowerCase() === text.toLowerCase())) continue
    out.push(text)
  }
  return out.join(' ')
}

function record(
  partial: Omit<DnsEgressRecord, 'status'> & { status?: DnsEgressRecord['status'] },
): DnsEgressRecord {
  return { status: 'ok', ...partial }
}

async function lookupIpApi(ip: string): Promise<{ countryCode: string; flag: string; geo: string } | null> {
  try {
    const res = await fetch(`https://api.ipapi.is/?q=${encodeURIComponent(ip)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as IpApiGeo
    const countryCode = (data.location?.country_code || data.asn?.country || '').toUpperCase()
    const org = data.company?.name || data.asn?.org || data.datacenter?.datacenter || ''
    const geo = joinGeo([
      data.location?.country,
      data.location?.state,
      data.location?.city,
      org,
    ])
    if (!geo && !countryCode) return null
    return {
      countryCode,
      flag: countryFlag(countryCode),
      geo: geo || countryCode || '未知位置',
    }
  } catch {
    return null
  }
}

/** BrowserLeaks: resolve unique subdomains; JSON maps DNS exit IP → [cc, location, isp]. */
async function collectBrowserLeaks(): Promise<DnsEgressRecord[]> {
  const hosts: string[] = []
  for (let i = 0; i < 24; i++) {
    const kind = i % 2 === 0 ? 'dns4' : 'dns6'
    const tld = i < 8 ? 'net' : 'org'
    hosts.push(`${randomToken(12)}.${kind}.browserleaks.${tld}`)
  }

  const found = new Map<string, DnsEgressRecord>()
  const workers = 8

  async function runOne(host: string) {
    try {
      const res = await fetch(`https://${host}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      })
      if (!res.ok) return
      const data = (await res.json()) as Record<string, [string, string, string] | string>
      for (const [ip, meta] of Object.entries(data)) {
        if (ip === 'error' || found.has(ip)) continue
        if (!Array.isArray(meta) || meta.length < 2) continue
        const [cc, location, isp] = meta
        const countryCode = (cc || '').toUpperCase()
        found.set(
          ip,
          record({
            ip,
            countryCode,
            flag: countryFlag(countryCode),
            geo: joinGeo([location, isp]) || '未知位置',
            source: '国际browserleaks',
          }),
        )
      }
    } catch {
      // continue
    }
  }

  let idx = 0
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (idx < hosts.length) {
        const host = hosts[idx++]
        await runOne(host)
      }
    }),
  )

  return [...found.values()]
}

type NeteaseBootstrap = {
  ok?: boolean
  probe?: string
  error?: string
}

type NeteaseInfo = {
  dns: string
  geo: string
  isp: string
  province: string
  city: string
  clientIp: string
}

/** Only NetEase's one-shot nstool probe hosts may be loaded as a script. */
function nstoolInfoUrl(probe: string): string | null {
  try {
    const url = new URL(probe)
    if (url.protocol !== 'https:') return null
    if (!/^only-[a-z0-9-]+\.nstool\.(netease|tx163)\.com$/.test(url.hostname)) return null
    return `https://${url.hostname}/info.js`
  } catch {
    return null
  }
}

/**
 * Load NetEase info.js in an iframe so the visitor's recursive resolver queries
 * the only-* hostname (true DNS egress) and the browser honours the GBK charset.
 * The iframe is sandboxed without allow-same-origin: the third-party script runs
 * in an opaque origin, cannot reach this page, and only hands back the fields
 * below through postMessage.
 */
function loadNeteaseInfoJs(probeBase: string): Promise<NeteaseInfo | null> {
  const infoUrl = nstoolInfoUrl(probeBase)
  if (!infoUrl) return Promise.resolve(null)

  return new Promise((resolve) => {
    const token = randomToken(16)
    const iframe = document.createElement('iframe')
    iframe.setAttribute('sandbox', 'allow-scripts')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.tabIndex = -1
    iframe.style.cssText =
      'position:absolute;width:0;height:0;border:0;clip:rect(0,0,0,0);overflow:hidden'

    let settled = false
    const finish = (value: NeteaseInfo | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      iframe.remove()
      resolve(value)
    }

    const text = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, 200) : '')

    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return
      const data = event.data as Record<string, unknown> | null
      if (!data || data.token !== token) return
      const dns = text(data.dns)
      if (!dns) {
        finish(null)
        return
      }
      const province = text(data.province)
      const city = text(data.city)
      const isp = text(data.isp)
      finish({
        dns,
        province,
        city,
        isp,
        geo: [province, city, isp].filter(Boolean).join(' ') || '未知位置',
        clientIp: text(data.ip),
      })
    }

    const timer = window.setTimeout(() => finish(null), 10000)
    window.addEventListener('message', onMessage)

    const report = `function send(ok){parent.postMessage(ok?{token:'${token}',dns:window.dns,province:window.dns_province,city:window.dns_city,isp:window.dns_isp,ip:window.ip}:{token:'${token}'},'*')}`
    iframe.srcdoc = `<!doctype html><script>${report}</` + `script><script charset="gbk" src="${infoUrl}" onload="send(true)" onerror="send(false)"></` + 'script>'
    document.body.appendChild(iframe)
  })
}

async function collectNetease(): Promise<{
  netease: DnsEgressRecord | null
  neteaseIpApi: DnsEgressRecord | null
}> {
  try {
    const res = await fetch('/api/dns-netease', {
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    })
    const boot = (await res.json()) as NeteaseBootstrap
    if (!res.ok || !boot.ok || !boot.probe) {
      return { netease: null, neteaseIpApi: null }
    }

    const data = await loadNeteaseInfoJs(boot.probe)
    if (!data?.dns) {
      return { netease: null, neteaseIpApi: null }
    }

    const netease = record({
      ip: data.dns,
      countryCode: '',
      flag: '',
      geo: data.geo || data.isp || '未知位置',
      source: '国内netease',
    })

    // Enrich with ipapi for dual-source row (flag + English/structured geo).
    const geo = await lookupIpApi(data.dns)
    const neteaseIpApi = geo
      ? record({
          ip: data.dns,
          countryCode: geo.countryCode,
          flag: geo.flag,
          geo: geo.geo,
          source: '国内国际neteaseipapi',
        })
      : record({
          ip: data.dns,
          countryCode: '',
          flag: '',
          geo: data.geo || '未知位置',
          source: '国内国际neteaseipapi',
        })

    // Prefer filling flag for plain netease from ipapi when available.
    if (geo) {
      netease.countryCode = geo.countryCode
      netease.flag = geo.flag
    }

    return { netease, neteaseIpApi }
  } catch {
    return { netease: null, neteaseIpApi: null }
  }
}

/** bash.ws DNS leak API — also used by many VPN leak checkers (incl. Surfshark-style tests). */
async function collectBashWs(): Promise<DnsEgressRecord[]> {
  try {
    const idRes = await fetch('https://bash.ws/id', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (!idRes.ok) return []
    const id = (await idRes.text()).trim()
    if (!id) return []

    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        fetch(`https://${i + 1}.${id}.bash.ws`, {
          cache: 'no-store',
          mode: 'no-cors',
          signal: AbortSignal.timeout(8000),
        }).catch(() => null),
      ),
    )

    // Allow authoritative side a moment to aggregate resolver IPs.
    await new Promise((r) => setTimeout(r, 400))

    const res = await fetch(`https://bash.ws/dnsleak/test/${encodeURIComponent(id)}?json`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return []
    const rows = (await res.json()) as Array<{
      ip?: string
      country?: string
      country_name?: string
      asn?: string
      type?: string
    }>

    const dnsRows = rows.filter((r) => r.type === 'dns' && r.ip)
    const out: DnsEgressRecord[] = []

    for (const row of dnsRows) {
      const ip = row.ip!
      const countryCode = (row.country || '').toUpperCase()
      const asn = (row.asn || '').replace(/^AS\d+\s*/i, '')
      out.push(
        record({
          ip,
          countryCode,
          flag: countryFlag(countryCode),
          geo: joinGeo([row.country_name, asn]) || '未知位置',
          source: '国际surfshark',
        }),
      )
    }

    // Also emit ipapi-enriched views for a few IPs (国际ipapi).
    const sample = dnsRows.slice(0, 6)
    await Promise.all(
      sample.map(async (row) => {
        const ip = row.ip!
        const geo = await lookupIpApi(ip)
        if (!geo) return
        out.push(
          record({
            ip,
            countryCode: geo.countryCode,
            flag: geo.flag,
            geo: geo.geo,
            source: '国际ipapi',
          }),
        )
      }),
    )

    return out
  } catch {
    return []
  }
}

function dedupeKey(row: DnsEgressRecord): string {
  return `${row.source}::${row.ip}`
}

function sortRows(rows: DnsEgressRecord[]): DnsEgressRecord[] {
  const sourceOrder = [
    '国内国际neteaseipapi',
    '国内netease',
    '国际ipapi',
    '国际browserleaks',
    '国际surfshark',
  ]
  return [...rows].sort((a, b) => {
    const ai = sourceOrder.indexOf(a.source)
    const bi = sourceOrder.indexOf(b.source)
    if (ai !== bi) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
    return a.ip.localeCompare(b.ip)
  })
}

/** Detect DNS egress / resolver IPs via NetEase, BrowserLeaks, bash.ws (+ ipapi geo). */
export async function fetchDnsEgress(): Promise<DnsEgressRecord[]> {
  const [browserLeaks, neteasePair, bash] = await Promise.all([
    collectBrowserLeaks(),
    collectNetease(),
    collectBashWs(),
  ])

  const map = new Map<string, DnsEgressRecord>()
  const push = (row: DnsEgressRecord | null) => {
    if (!row?.ip) return
    map.set(dedupeKey(row), row)
  }

  push(neteasePair.neteaseIpApi)
  push(neteasePair.netease)
  for (const row of browserLeaks) push(row)
  for (const row of bash) push(row)

  const rows = sortRows([...map.values()].filter((r) => r.status === 'ok' && r.ip && r.ip !== '—'))
  return rows
}

/** Mainland China egress — country code first, then Chinese geo/ISP hints. */
function isMainlandEgress(row: DnsEgressRecord): boolean {
  const cc = (row.countryCode || '').toUpperCase()
  if (cc === 'CN') return true
  if (cc && cc !== 'CN') return false
  return /中国|电信|联通|移动|广电|铁通|鹏博士|长城宽带|北京|上海|广东|浙江|江苏|四川|湖北|河南|河北|福建|山东|湖南|安徽|辽宁|陕西|深圳|广州|杭州|成都|重庆|武汉|南京|天津|苏州|青岛|东莞|宁波|厦门|福州|济南|合肥|郑州|长沙|沈阳|大连|西安|昆明|南昌|贵阳|南宁|海口|石家庄|太原|哈尔滨|长春|呼和浩特|乌鲁木齐|拉萨|银川|西宁|兰州/.test(
    row.geo || '',
  )
}

/** Pick one mainland + one international row for the compact panel. */
export function summarizeDnsEgress(rows: DnsEgressRecord[]): DnsEgressSummary[] {
  const ok = rows.filter((r) => r.status === 'ok' && r.ip)

  // Prefer detector source, but correct the common Worker-DNS swap: a「国内」row
  // that is clearly overseas while an「国际」row is clearly CN.
  let domestic =
    ok.find((r) => r.source.startsWith('国内') && isMainlandEgress(r)) ||
    ok.find((r) => r.source.startsWith('国内'))
  let intl =
    ok.find((r) => r.source.startsWith('国际') && !isMainlandEgress(r)) ||
    ok.find((r) => r.source.startsWith('国际'))

  if (domestic && intl && !isMainlandEgress(domestic) && isMainlandEgress(intl)) {
    const swapped = domestic
    domestic = intl
    intl = swapped
  }

  // If only international detectors returned a CN resolver, surface it as 内地.
  if (!domestic) {
    domestic = ok.find((r) => isMainlandEgress(r))
    if (domestic && intl?.ip === domestic.ip) {
      intl = ok.find((r) => r.ip !== domestic!.ip && !isMainlandEgress(r)) || intl
    }
  }

  const toSummary = (
    region: '内地' | '国际',
    row: DnsEgressRecord | undefined,
  ): DnsEgressSummary => {
    if (!row) {
      return {
        region,
        status: 'fail',
        ip: null,
        flag: '',
        geo: region === '内地' ? '国内检测源未返回 DNS 出口' : '国际检测源未返回 DNS 出口',
        source: '',
        message: '未检测到',
      }
    }
    return {
      region,
      status: 'ok',
      ip: row.ip,
      flag: row.flag,
      geo: row.geo || '未知位置',
      source: row.source,
    }
  }

  return [toSummary('内地', domestic), toSummary('国际', intl)]
}

/** @deprecated kept for diagnostics type migration aliases */
export async function fetchDnsInfo(): Promise<DnsEgressRecord[]> {
  return fetchDnsEgress()
}
