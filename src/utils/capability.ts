export type CapabilityLevel = 'ok' | 'partial' | 'unknown' | 'fail'

/** Classify capability-like status text; null = not a status (plain value). */
export function capabilityLevel(text: string): CapabilityLevel | null {
  const t = text.trim()
  if (!t || t === '—') return null
  if (/部分支持|需 HTTPS/.test(t)) return 'partial'
  if (/^开启/.test(t) || /^支持/.test(t) || t === '已检测到') return 'ok'
  if (t === '未知') return 'unknown'
  if (/^(不支持|关闭|未安装)/.test(t)) return 'fail'
  return null
}
