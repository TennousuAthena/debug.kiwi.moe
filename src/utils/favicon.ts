/** Same-origin favicon proxy (Cloudflare Pages Function + Vite middleware). */
export function faviconUrl(domainOrUrl: string, sz = 32): string {
  let domain = domainOrUrl.trim()
  try {
    if (/^https?:\/\//i.test(domain)) domain = new URL(domain).hostname
  } catch {
    // keep as-is
  }
  domain = domain.replace(/^\./, '').toLowerCase()
  return `/api/favicon?domain=${encodeURIComponent(domain)}&sz=${sz}`
}
