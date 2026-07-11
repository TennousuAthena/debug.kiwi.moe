import type { IpRecord } from '../types'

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
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await promise
  } finally {
    clearTimeout(timer)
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

async function fromCloudflare(): Promise<IpRecord | null> {
  try {
    const text = await fetchText('https://www.cloudflare.com/cdn-cgi/trace')
    const t = parseCfTrace(text)
    if (!t.ip) return null
    return {
      ip: t.ip,
      location: formatLocation([t.loc, t.colo ? `CF ${t.colo}` : '']),
      source: 'Cloudflare',
      org: undefined,
    }
  } catch {
    return null
  }
}

async function fromIpSb(): Promise<IpRecord | null> {
  try {
    const data = await fetchJson<{
      ip: string
      country?: string
      region?: string
      city?: string
      organization?: string
      isp?: string
    }>('https://api.ip.sb/geoip')
    if (!data.ip) return null
    return {
      ip: data.ip,
      location: formatLocation([data.country, data.region, data.city, data.organization || data.isp]),
      source: 'ip.sb',
      org: data.organization || data.isp,
    }
  } catch {
    return null
  }
}

async function fromIpWho(): Promise<IpRecord | null> {
  try {
    const data = await fetchJson<{
      success: boolean
      ip: string
      country?: string
      region?: string
      city?: string
      connection?: { org?: string; isp?: string }
    }>('https://ipwho.is/')
    if (!data.success || !data.ip) return null
    return {
      ip: data.ip,
      location: formatLocation([
        data.country,
        data.region,
        data.city,
        data.connection?.org || data.connection?.isp,
      ]),
      source: 'ipwho.is',
      org: data.connection?.org || data.connection?.isp,
    }
  } catch {
    return null
  }
}

async function fromIpInfo(): Promise<IpRecord | null> {
  try {
    const data = await fetchJson<{
      ip: string
      city?: string
      region?: string
      country?: string
      org?: string
    }>('https://ipinfo.io/json')
    if (!data.ip) return null
    return {
      ip: data.ip,
      location: formatLocation([data.country, data.region, data.city, data.org]),
      source: 'ipinfo.io',
      org: data.org,
    }
  } catch {
    return null
  }
}

/** Fetch public IP + geo from multiple real endpoints and keep distinct views. */
export async function fetchIpInfo(): Promise<IpRecord[]> {
  const settled = await Promise.all([
    fromCloudflare(),
    fromIpSb(),
    fromIpWho(),
    fromIpInfo(),
  ])

  const seen = new Set<string>()
  const records: IpRecord[] = []

  for (const item of settled) {
    if (!item) continue
    const key = `${item.ip}|${item.location}`
    if (seen.has(key)) continue
    seen.add(key)
    records.push(item)
  }

  // Prefer showing at least two perspectives when possible
  if (records.length === 1) {
    const only = records[0]
    const alt = settled.find((r) => r && r.ip === only.ip && r.location !== only.location)
    if (alt) records.push(alt)
  }

  return records.slice(0, 4)
}

export function detailIpUrl(ip?: string): string {
  if (!ip) return 'https://ipinfo.io'
  return `https://ipinfo.io/${encodeURIComponent(ip)}`
}

export { parseCfTrace, fetchText, fetchJson, withTimeout }
