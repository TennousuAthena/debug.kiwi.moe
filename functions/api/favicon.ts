/**
 * Cloudflare Pages Function — reverse-proxy site favicons with edge Cache API.
 * Does not call Google; upstream is DuckDuckGo icons, then origin /favicon.ico.
 */
export async function onRequest(context: {
  request: Request
  waitUntil: (promise: Promise<unknown>) => void
}): Promise<Response> {
  const reqUrl = new URL(context.request.url)
  const raw = (reqUrl.searchParams.get('domain') || '').trim().toLowerCase()
  const domain = raw.replace(/^https?:\/\//, '').split('/')[0].split(':')[0]
  const sz = clampSize(reqUrl.searchParams.get('sz'))

  if (!isSafeDomain(domain)) {
    return new Response('invalid domain', {
      status: 400,
      headers: { 'cache-control': 'no-store' },
    })
  }

  const cache = caches.default
  const cacheKey = new Request(`https://favicon.kiwi.local/v1/${domain}?sz=${sz}`, {
    method: 'GET',
  })

  const cached = await cache.match(cacheKey)
  if (cached) {
    const hit = new Response(cached.body, cached)
    hit.headers.set('x-favicon-cache', 'HIT')
    hit.headers.set('access-control-allow-origin', '*')
    return hit
  }

  const upstream = await fetchFavicon(domain)
  if (!upstream) {
    return new Response('favicon not found', {
      status: 404,
      headers: {
        'cache-control': 'public, max-age=300',
        'access-control-allow-origin': '*',
      },
    })
  }

  const headers = new Headers()
  headers.set('content-type', upstream.contentType)
  headers.set('cache-control', 'public, max-age=86400, s-maxage=604800')
  headers.set('access-control-allow-origin', '*')
  headers.set('x-favicon-cache', 'MISS')
  headers.set('x-favicon-source', upstream.source)

  const response = new Response(upstream.body, { status: 200, headers })
  context.waitUntil(cache.put(cacheKey, response.clone()))
  return response
}

function clampSize(raw: string | null): number {
  const n = Number(raw || 32)
  if (!Number.isFinite(n)) return 32
  return Math.min(128, Math.max(16, Math.round(n)))
}

function isSafeDomain(domain: string): boolean {
  if (!domain || domain.length > 253) return false
  if (domain.includes('..') || domain.startsWith('.') || domain.endsWith('.')) return false
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) ||
    /^[a-z0-9-]+$/.test(domain)
}

async function fetchFavicon(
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
        // Cache at Cloudflare edge while fetching upstream.
        cf: {
          cacheEverything: true,
          cacheTtl: item.source === 'duckduckgo' ? 86400 : 3600,
        },
      } as RequestInit)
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
