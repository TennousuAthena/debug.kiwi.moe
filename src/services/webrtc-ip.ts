import type { StunProbeResult } from '../types'

const STUN_SERVERS: Array<{
  host: string
  urls: string
  label: string
}> = [
  {
    host: 'stun.miwifi.com',
    urls: 'stun:stun.miwifi.com',
    label: '国内小米路由器',
  },
  {
    host: '39.107.142.158',
    urls: 'stun:39.107.142.158',
    label: '国内Bilibili',
  },
  {
    host: 'stun.l.google.com:19302',
    urls: 'stun:stun.l.google.com:19302',
    label: '国际Google',
  },
  {
    host: 'global.stun.twilio.com',
    urls: 'stun:global.stun.twilio.com',
    label: '国际Twilio (Global)',
  },
  {
    host: 'jp1.stun.twilio.com',
    urls: 'stun:jp1.stun.twilio.com',
    label: '国际Twilio (JP)',
  },
  {
    host: 'sg1.stun.twilio.com',
    urls: 'stun:sg1.stun.twilio.com',
    label: '国际Twilio (SG)',
  },
]

const GEO_CACHE = new Map<string, { country: string; countryCode: string; geo: string; flag: string }>()

function countryFlag(code?: string): string {
  if (!code || code.length !== 2) return ''
  const cc = code.toUpperCase()
  return String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0)))
}

async function lookupGeo(ip: string): Promise<{ country: string; countryCode: string; geo: string; flag: string }> {
  const cached = GEO_CACHE.get(ip)
  if (cached) return cached

  try {
    const res = await fetch(`https://api.ip.sb/geoip/${encodeURIComponent(ip)}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const data = (await res.json()) as {
        country?: string
        country_code?: string
        region?: string
        city?: string
        organization?: string
        isp?: string
      }
      const countryCode = data.country_code || ''
      const result = {
        country: data.country || countryCode || '未知',
        countryCode,
        flag: countryFlag(countryCode),
        geo: [data.country, data.city || data.region, data.organization || data.isp]
          .filter(Boolean)
          .join(' '),
      }
      GEO_CACHE.set(ip, result)
      return result
    }
  } catch {
    // fall through
  }

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean
        country?: string
        country_code?: string
        region?: string
        city?: string
        connection?: { isp?: string; org?: string }
      }
      if (data.success !== false) {
        const countryCode = data.country_code || ''
        const result = {
          country: data.country || countryCode || '未知',
          countryCode,
          flag: countryFlag(countryCode),
          geo: [
            data.country,
            data.city || data.region,
            data.connection?.org || data.connection?.isp,
          ]
            .filter(Boolean)
            .join(' '),
        }
        GEO_CACHE.set(ip, result)
        return result
      }
    }
  } catch {
    // ignore
  }

  const fallback = { country: '未知', countryCode: '', geo: '地理位置获取失败', flag: '' }
  GEO_CACHE.set(ip, fallback)
  return fallback
}

function parseSrflxIp(candidate: RTCIceCandidate): string | null {
  if (candidate.type && candidate.type !== 'srflx' && candidate.type !== 'relay') {
    return null
  }
  const address = candidate.address || null
  if (address && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) {
    if (
      address.startsWith('10.') ||
      address.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)
    ) {
      return null
    }
    return address
  }

  const raw = candidate.candidate || ''
  const m = raw.match(
    /candidate:\S+\s+\d+\s+udp\s+\d+\s+(\d{1,3}(?:\.\d{1,3}){3})\s+\d+\s+typ\s+(srflx|relay)/i,
  )
  return m?.[1] || null
}

function probeStun(urls: string, timeoutMs = 5000): Promise<string | null> {
  return new Promise((resolve) => {
    let done = false
    let pc: RTCPeerConnection | null = null

    const finish = (ip: string | null) => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      try {
        pc?.close()
      } catch {
        // ignore
      }
      resolve(ip)
    }

    const timer = window.setTimeout(() => finish(null), timeoutMs)

    try {
      pc = new RTCPeerConnection({
        iceServers: [{ urls }],
      })
      pc.createDataChannel('kiwi-stun')

      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          if (!done) finish(null)
          return
        }
        const ip = parseSrflxIp(event.candidate)
        if (ip) finish(ip)
      }

      pc.createOffer()
        .then((offer) => pc!.setLocalDescription(offer))
        .catch(() => finish(null))
    } catch {
      finish(null)
    }
  })
}

async function probeOne(server: (typeof STUN_SERVERS)[number]): Promise<StunProbeResult> {
  const base: StunProbeResult = {
    host: server.host,
    label: server.label,
    status: 'loading',
    ip: null,
    country: '',
    countryCode: '',
    flag: '',
    geo: '',
  }

  try {
    const ip = await probeStun(server.urls)
    if (!ip) {
      return { ...base, status: 'fail', geo: '获取失败' }
    }
    const geo = await lookupGeo(ip)
    return {
      ...base,
      status: 'ok',
      ip,
      country: geo.country,
      countryCode: geo.countryCode,
      flag: geo.flag,
      geo: geo.geo || geo.country,
    }
  } catch {
    return { ...base, status: 'fail', geo: '获取失败' }
  }
}

/** Probe public IP via WebRTC STUN (UDP) against multiple servers. */
export async function fetchStunProbes(
  onUpdate?: (rows: StunProbeResult[]) => void,
): Promise<StunProbeResult[]> {
  const rows: StunProbeResult[] = STUN_SERVERS.map((s) => ({
    host: s.host,
    label: s.label,
    status: 'loading',
    ip: null,
    country: '',
    countryCode: '',
    flag: '',
    geo: '检测中…',
  }))
  onUpdate?.([...rows])

  await Promise.all(
    STUN_SERVERS.map(async (server, index) => {
      rows[index] = await probeOne(server)
      onUpdate?.([...rows])
    }),
  )

  return rows
}
