import type { ThreatScoreInfo, WarpInfo } from '../types'
import { fetchText, parseCfTrace } from './ip'

export async function fetchWarpInfo(): Promise<WarpInfo> {
  const text = await fetchText('https://www.cloudflare.com/cdn-cgi/trace')
  const t = parseCfTrace(text)
  const warp = (t.warp || 'off').toLowerCase()
  return {
    enabled: warp !== 'off',
    plus: warp === 'plus',
    colo: t.colo,
    gateway: (t.gateway || 'off').toLowerCase() === 'on',
  }
}

interface CfApiPayload {
  threatScore?: number | null
  botManagementScore?: number | null
  colo?: string
  country?: string
  asOrganization?: string
  source?: string
}

export async function fetchThreatScore(): Promise<ThreatScoreInfo> {
  try {
    const res = await fetch('/api/cf', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const data = (await res.json()) as CfApiPayload & { message?: string }
      if (typeof data.threatScore === 'number') {
        return { score: data.threatScore, status: 'ok' }
      }
      // Newer CF deployments expose bot score instead of deprecated threatScore
      if (typeof data.botManagementScore === 'number') {
        const mapped = Math.max(0, Math.round((99 - data.botManagementScore) * 0.6))
        return { score: mapped, status: 'ok', message: '基于 Cloudflare Bot Score 映射' }
      }
      return {
        score: null,
        status: 'fail',
        message:
          data.message || '部署到 Cloudflare Pages 后可通过 /api/cf 读取真实威胁指数',
      }
    }
  } catch {
    // undeployed / network error
  }

  return {
    score: null,
    status: 'fail',
    message: '部署到 Cloudflare Pages 后可通过 /api/cf 读取真实威胁指数',
  }
}
