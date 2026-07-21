import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

type Provider = {
  name: string
  region: '国内' | '国际'
  status: 'ok' | 'fail'
  ip: string | null
  detail: string
  rawSource?: string
}

function join(parts: Array<string | undefined | null>) {
  return parts.filter(Boolean).join(' ')
}

async function fetchText(url: string) {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'User-Agent': 'Mozilla/5.0' },
  })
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

async function buildIpProviders(): Promise<Provider[]> {
  const ipip = async (): Promise<Provider> => {
    const base: Provider = {
      name: 'iP138.com',
      region: '国内',
      status: 'fail',
      ip: null,
      detail: '获取失败',
    }
    try {
      const text = await fetchText('https://myip.ipip.net')
      const ip = text.match(/(\d{1,3}(?:\.\d{1,3}){3})/)?.[1] || null
      const loc =
        text.match(/来自于：\s*(.+)/)?.[1]?.replace(/\s+/g, ' ').trim() || '未知位置'
      if (!ip) return base
      return { ...base, status: 'ok', ip, detail: loc, rawSource: 'myip.ipip.net' }
    } catch {
      return base
    }
  }

  const myIpLa = async (): Promise<Provider> => {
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

  const cloudflare = async (): Promise<Provider> => {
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
        // keep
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

  const ipinfo = async (): Promise<Provider> => {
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

  return Promise.all([ipip(), myIpLa(), cloudflare(), ipinfo()])
}

async function fetchNeteaseProbe(clientIp?: string): Promise<{
  ok: boolean
  probe?: string
  clientIp?: string
  source?: string
  error?: string
}> {
  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0',
      Accept: 'text/html,*/*',
    }
    if (clientIp) headers['X-Forwarded-For'] = clientIp

    const landingRes = await fetch('https://nstool.netease.com/', {
      cache: 'no-store',
      headers,
    })
    if (!landingRes.ok) throw new Error(`HTTP ${landingRes.status}`)
    const buf = Buffer.from(await landingRes.arrayBuffer())
    let landing: string
    try {
      landing = new TextDecoder('gbk').decode(buf)
    } catch {
      landing = buf.toString('utf8')
    }
    const match = landing.match(/https:\/\/only-[^"'>\s]+/)
    if (!match) return { ok: false, error: 'nstool iframe not found' }
    return {
      ok: true,
      probe: match[0].replace(/\/?$/, '/'),
      clientIp: clientIp || '',
      source: 'netease-nstool',
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'failed' }
  }
}

function isSafeFaviconDomain(domain: string): boolean {
  if (!domain || domain.length > 253) return false
  if (domain.includes('..') || domain.startsWith('.') || domain.endsWith('.')) return false
  // Multi-label FQDNs, plus single-label hosts (e.g. localhost) for local testing.
  return (
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) ||
    /^[a-z0-9-]+$/.test(domain)
  )
}

async function fetchFaviconBinary(
  domain: string,
): Promise<{ body: ArrayBuffer; contentType: string; source: string } | null> {
  const candidates: Array<{ url: string; source: string }> = [
    {
      url: `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
      source: 'duckduckgo',
    },
    {
      url: `https://${domain}/favicon.ico`,
      source: 'origin',
    },
  ]

  for (const item of candidates) {
    try {
      const res = await fetch(item.url, {
        redirect: 'follow',
        headers: {
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          'User-Agent': 'Mozilla/5.0 (compatible; KiwiDebugFavicon/1.0)',
        },
      })
      if (!res.ok) continue
      const contentType = (res.headers.get('content-type') || '').toLowerCase()
      if (contentType && !contentType.startsWith('image/') && !contentType.includes('icon')) {
        continue
      }
      const body = await res.arrayBuffer()
      if (!body.byteLength || body.byteLength > 512_000) continue
      return {
        body,
        contentType: contentType.startsWith('image/') ? contentType : 'image/x-icon',
        source: item.source,
      }
    } catch {
      // try next
    }
  }
  return null
}

function localApis(): Plugin {
  const attach = (server: { middlewares: { use: Function } }) => {
    server.middlewares.use('/api/cf', (_req: unknown, res: { setHeader: Function; end: Function }) => {
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(
        JSON.stringify({
          threatScore: null,
          botManagementScore: null,
          source: 'vite-dev',
          message:
            '本地开发环境无法读取 Cloudflare request.cf，请部署到 Cloudflare Pages 获取真实威胁指数',
        }),
      )
    })

    server.middlewares.use(
      '/api/dns-netease',
      async (
        req: { headers?: Record<string, string | string[] | undefined> },
        res: { setHeader: Function; end: Function; statusCode: number },
      ) => {
        const xff = req.headers?.['x-forwarded-for']
        const clientIp = Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff.split(',')[0]?.trim() : ''
        const payload = await fetchNeteaseProbe(clientIp || undefined)
        res.statusCode = payload.ok ? 200 : 502
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify(payload))
      },
    )

    server.middlewares.use(
      '/api/ip-providers',
      async (_req: unknown, res: { setHeader: Function; end: Function; statusCode: number }) => {
        try {
          const providers = await buildIpProviders()
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.setHeader('cache-control', 'no-store')
          res.end(JSON.stringify(providers))
        } catch (err) {
          res.statusCode = 500
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'failed',
            }),
          )
        }
      },
    )

    server.middlewares.use(
      '/api/favicon',
      async (
        req: { url?: string; originalUrl?: string },
        res: { setHeader: Function; end: Function; statusCode: number },
      ) => {
        const full = req.originalUrl || req.url || '/'
        const url = new URL(full, 'http://localhost')
        const raw = (url.searchParams.get('domain') || '').trim().toLowerCase()
        const domain = raw.replace(/^https?:\/\//, '').split('/')[0].split(':')[0]

        if (!isSafeFaviconDomain(domain)) {
          res.statusCode = 400
          res.setHeader('cache-control', 'no-store')
          res.end('invalid domain')
          return
        }

        const upstream = await fetchFaviconBinary(domain)
        if (!upstream) {
          res.statusCode = 404
          res.setHeader('cache-control', 'public, max-age=300')
          res.setHeader('access-control-allow-origin', '*')
          res.end('favicon not found')
          return
        }

        res.statusCode = 200
        res.setHeader('content-type', upstream.contentType)
        res.setHeader('cache-control', 'public, max-age=86400')
        res.setHeader('access-control-allow-origin', '*')
        res.setHeader('x-favicon-source', upstream.source)
        res.end(Buffer.from(upstream.body))
      },
    )
  }

  return {
    name: 'local-apis',
    configureServer(server) {
      attach(server)
    },
    configurePreviewServer(server) {
      attach(server)
    },
  }
}

export default defineConfig({
  plugins: [vue(), localApis()],
  server: {
    port: 5173,
  },
  preview: {
    port: 4173,
  },
})
