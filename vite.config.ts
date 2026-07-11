import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

/** Local stand-in for Cloudflare Pages `/api/cf` during `bun dev`. */
function localCfApi(): Plugin {
  return {
    name: 'local-cf-api',
    configureServer(server) {
      server.middlewares.use('/api/cf', (_req, res) => {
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
    },
  }
}

export default defineConfig({
  plugins: [vue(), localCfApi()],
  server: {
    port: 5173,
  },
})
