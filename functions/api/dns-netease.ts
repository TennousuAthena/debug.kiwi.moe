/**
 * Cloudflare Pages Function — proxies NetEase DNS egress (nstool) info.js.
 * Browser cannot read nstool directly due to missing CORS / mixed-content redirects.
 */
export async function onRequest(): Promise<Response> {
  try {
    const landing = await fetch('https://nstool.netease.com/', {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'text/html,*/*',
      },
    })
    const html = await landing.text()
    const match = html.match(/https:\/\/only-[^"'>\s]+/)
    if (!match) {
      return json({ ok: false, error: 'nstool iframe not found' }, 502)
    }

    const base = match[0].replace(/\/?$/, '/')
    const infoRes = await fetch(`${base}info.js`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: '*/*',
      },
    })
    const raw = await infoRes.text()
    const text = decodeMaybeGbk(raw, infoRes.headers.get('content-type'))

    const dns = pickJsString(text, 'dns')
    if (!dns) {
      return json({ ok: false, error: 'dns field missing', raw: text.slice(0, 400) }, 502)
    }

    const geo = [pickJsString(text, 'dns_province'), pickJsString(text, 'dns_city'), pickJsString(text, 'dns_isp')]
      .filter(Boolean)
      .join(' ')

    return json({
      ok: true,
      dns,
      geo: geo || '未知位置',
      isp: pickJsString(text, 'dns_isp') || '',
      province: pickJsString(text, 'dns_province') || '',
      city: pickJsString(text, 'dns_city') || '',
      clientIp: pickJsString(text, 'ip') || '',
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

function pickJsString(source: string, key: string): string | null {
  const re = new RegExp(`var\\s+${key}\\s*=\\s*'([^']*)'`)
  return source.match(re)?.[1] ?? null
}

function decodeMaybeGbk(raw: string, contentType: string | null): string {
  const ct = (contentType || '').toLowerCase()
  if (ct.includes('utf-8') || ct.includes('utf8')) return raw
  // Node/Workers often decode as latin1 when charset is wrong; attempt TextDecoder if bytes look like GBK.
  try {
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0) & 0xff)
    return new TextDecoder('gbk').decode(bytes)
  } catch {
    return raw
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
