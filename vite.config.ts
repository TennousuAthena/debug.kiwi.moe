import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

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
