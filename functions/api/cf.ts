/**
 * Cloudflare Pages Function — returns real request.cf fields including threatScore.
 * Available only when the site is deployed on Cloudflare Pages.
 */
export async function onRequest(context: {
  request: Request
  data?: unknown
}): Promise<Response> {
  const cf = (context.request as Request & { cf?: CfProperties }).cf

  const body = {
    threatScore: typeof cf?.threatScore === 'number' ? cf.threatScore : null,
    botManagementScore:
      typeof cf?.botManagement?.score === 'number' ? cf.botManagement.score : null,
    colo: cf?.colo ?? null,
    country: cf?.country ?? null,
    city: cf?.city ?? null,
    continent: cf?.continent ?? null,
    latitude: cf?.latitude ?? null,
    longitude: cf?.longitude ?? null,
    timezone: cf?.timezone ?? null,
    asOrganization: cf?.asOrganization ?? null,
    httpProtocol: cf?.httpProtocol ?? null,
    tlsVersion: cf?.tlsVersion ?? null,
    source: 'cloudflare-pages-function',
  }

  return new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    },
  })
}

interface CfProperties {
  threatScore?: number
  colo?: string
  country?: string
  city?: string
  continent?: string
  latitude?: string
  longitude?: string
  timezone?: string
  asOrganization?: string
  httpProtocol?: string
  tlsVersion?: string
  botManagement?: { score?: number }
}
