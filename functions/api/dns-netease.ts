/**
 * Cloudflare Pages Function — NetEase nstool probe bootstrap + optional info.js proxy.
 *
 * DNS leak detection keys off whoever *resolves* the only-* hostname. A Worker-side
 * fetch would record Cloudflare's resolver, not the visitor's — so the browser must
 * load info.js itself. This endpoint only discovers the only-* probe URL (using the
 * visitor's IP via X-Forwarded-For) and can optionally fetch/parse info.js with
 * correct GBK decoding when `?host=` is provided.
 */
export async function onRequest(context: { request: Request }): Promise<Response> {
  try {
    const req = context.request
    const url = new URL(req.url)
    const hostParam = (url.searchParams.get('host') || '').trim().toLowerCase()

    if (hostParam) {
      if (!isSafeNstoolHost(hostParam)) {
        return json({ ok: false, error: 'invalid host' }, 400)
      }
      return await fetchInfoJs(hostParam)
    }

    const clientIp = clientIpFrom(req)
    const landingHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      Accept: 'text/html,*/*',
    }
    // NetEase embeds the perceived client IP into only-{n}-{ip}.nstool...
    if (clientIp) landingHeaders['X-Forwarded-For'] = clientIp

    const landing = await fetch('https://nstool.netease.com/', {
      redirect: 'follow',
      headers: landingHeaders,
    })
    const html = decodeGbkBytes(new Uint8Array(await landing.arrayBuffer()))
    const match = html.match(/https:\/\/only-[^"'>\s]+/)
    if (!match) {
      return json({ ok: false, error: 'nstool iframe not found' }, 502)
    }

    const probe = match[0].replace(/\/?$/, '/')
    return json({
      ok: true,
      probe,
      clientIp: clientIp || '',
      source: 'netease-nstool',
    })
  } catch (err) {
    return json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'netease proxy failed',
      },
      502,
    )
  }
}

async function fetchInfoJs(host: string): Promise<Response> {
  const infoRes = await fetch(`https://${host}/info.js`, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      Accept: '*/*',
    },
  })
  if (!infoRes.ok) {
    return json({ ok: false, error: `info.js HTTP ${infoRes.status}` }, 502)
  }
  const text = decodeGbkBytes(new Uint8Array(await infoRes.arrayBuffer()))
  return json(parseInfoJs(text))
}

function parseInfoJs(text: string): Record<string, unknown> {
  const dns = pickJsString(text, 'dns')
  if (!dns) {
    return { ok: false, error: 'dns field missing', raw: text.slice(0, 400) }
  }
  const province = pickJsString(text, 'dns_province') || ''
  const city = pickJsString(text, 'dns_city') || ''
  const isp = pickJsString(text, 'dns_isp') || ''
  const geo = [province, city, isp].filter(Boolean).join(' ') || '未知位置'
  return {
    ok: true,
    dns,
    geo,
    isp,
    province,
    city,
    clientIp: pickJsString(text, 'ip') || '',
    source: 'netease-nstool',
  }
}

function clientIpFrom(req: Request): string {
  const cf = req.headers.get('CF-Connecting-IP')?.trim()
  if (cf) return cf
  const real = req.headers.get('True-Client-IP')?.trim()
  if (real) return real
  const xff = req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()
  return xff || ''
}

function isSafeNstoolHost(host: string): boolean {
  return /^only-\d+(?:-\d+){4}\.nstool\.netease\.com$/.test(host)
}

function pickJsString(source: string, key: string): string | null {
  const re = new RegExp(`var\\s+${key}\\s*=\\s*'([^']*)'`)
  return source.match(re)?.[1] ?? null
}

/** NetEase serves GBK; never use Response.text() (UTF-8) then re-decode. */
function decodeGbkBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder('gbk').decode(bytes)
  } catch {
    try {
      return new TextDecoder('utf-8').decode(bytes)
    } catch {
      return new TextDecoder('latin1').decode(bytes)
    }
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    },
  })
}
