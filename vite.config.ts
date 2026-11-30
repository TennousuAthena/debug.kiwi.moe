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
