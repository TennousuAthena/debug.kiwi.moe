import type { DnsRecord } from '../types'

interface DohAnswer {
  name: string
  type: number
  TTL?: number
  data: string
}

interface DohResponse {
  Status: number
  Answer?: DohAnswer[]
}

const TEST_HOST = 'www.baidu.com'

const RESOLVERS: Array<{ label: string; resolver: string; url: string }> = [
  {
    label: '电信',
    resolver: 'DNSPod DoH',
    url: `https://doh.pub/dns-query?name=${TEST_HOST}&type=A`,
  },
  {
    label: '联通',
    resolver: 'AliDNS DoH',
    url: `https://dns.alidns.com/resolve?name=${TEST_HOST}&type=A`,
  },
  {
    label: '移动',
    resolver: '360 DoH',
    url: `https://doh.360.cn/resolve?name=${TEST_HOST}&type=A`,
  },
  {
    label: '海外',
    resolver: 'Cloudflare DoH',
    url: `https://cloudflare-dns.com/dns-query?name=${TEST_HOST}&type=A`,
  },
]

function pickARecords(answer?: DohAnswer[]): string[] {
  if (!answer?.length) return []
  return answer.filter((a) => a.type === 1).map((a) => a.data)
}

async function queryResolver(item: (typeof RESOLVERS)[number]): Promise<DnsRecord> {
  try {
    const res = await fetch(item.url, {
      cache: 'no-store',
      headers: { Accept: 'application/dns-json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      return {
        label: item.label,
        resolver: item.resolver,
        status: 'fail',
        result: '获取失败',
        detail: `HTTP ${res.status}`,
      }
    }
    const data = (await res.json()) as DohResponse
    const ips = pickARecords(data.Answer)
    if (data.Status !== 0 || ips.length === 0) {
      return {
        label: item.label,
        resolver: item.resolver,
        status: 'fail',
        result: '获取失败',
        detail: `DNS status ${data.Status}`,
      }
    }
    return {
      label: item.label,
      resolver: item.resolver,
      status: 'ok',
      result: ips.join(', '),
      detail: `${TEST_HOST} → ${ips.join(', ')}`,
    }
  } catch (err) {
    return {
      label: item.label,
      resolver: item.resolver,
      status: 'fail',
      result: '获取失败',
      detail: err instanceof Error ? err.message : 'unknown',
    }
  }
}

export async function fetchDnsInfo(): Promise<DnsRecord[]> {
  const results = await Promise.all(RESOLVERS.map(queryResolver))

  const overseas = results.find((r) => r.label === '海外')
  if (overseas && overseas.status === 'fail') {
    try {
      const res = await fetch(`https://dns.google/resolve?name=${TEST_HOST}&type=A`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      const data = (await res.json()) as DohResponse
      const ips = pickARecords(data.Answer)
      if (res.ok && data.Status === 0 && ips.length) {
        overseas.status = 'ok'
        overseas.resolver = 'Google DoH'
        overseas.result = ips.join(', ')
        overseas.detail = `${TEST_HOST} → ${ips.join(', ')}`
      }
    } catch {
      // keep fail
    }
  }

  return results
}
