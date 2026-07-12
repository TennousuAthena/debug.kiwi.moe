import type { SimpleIcon } from 'simple-icons'
import {
  siAndroid,
  siApple,
  siArc,
  siBrave,
  siElectron,
  siFirefoxbrowser,
  siGooglechrome,
  siIos,
  siLinux,
  siMacos,
  siOpera,
  siSafari,
  siSamsung,
  siUbuntu,
  siVivaldi,
  siWechat,
} from 'simple-icons'
import { mdiLaptop, mdiMicrosoftEdge, mdiMicrosoftWindows, mdiWeb } from '@mdi/js'

export type BrandIconKind = 'os' | 'browser'

export type BrandIconDef = { path: string; viewBox: string }

function fromSimple(icon: SimpleIcon): BrandIconDef {
  return { path: icon.path, viewBox: '0 0 24 24' }
}

function fromMdi(path: string): BrandIconDef {
  return { path, viewBox: '0 0 24 24' }
}

/** First matching rule wins (more specific names first). */
const OS_RULES: Array<{ match: RegExp; icon: BrandIconDef }> = [
  { match: /^iPadOS|^iOS/i, icon: fromSimple(siIos) },
  { match: /^macOS|^Mac OS/i, icon: fromSimple(siMacos) },
  { match: /^Android/i, icon: fromSimple(siAndroid) },
  { match: /^Ubuntu/i, icon: fromSimple(siUbuntu) },
  { match: /^Linux/i, icon: fromSimple(siLinux) },
  { match: /^Windows/i, icon: fromMdi(mdiMicrosoftWindows) },
  { match: /^Chrome OS|^ChromeOS/i, icon: fromSimple(siGooglechrome) },
  { match: /^Apple/i, icon: fromSimple(siApple) },
]

const BROWSER_RULES: Array<{ match: RegExp; icon: BrandIconDef }> = [
  { match: /^Brave/i, icon: fromSimple(siBrave) },
  { match: /^Arc/i, icon: fromSimple(siArc) },
  { match: /^Vivaldi/i, icon: fromSimple(siVivaldi) },
  { match: /^Opera/i, icon: fromSimple(siOpera) },
  { match: /^Electron/i, icon: fromSimple(siElectron) },
  { match: /^Edge|Microsoft Edge/i, icon: fromMdi(mdiMicrosoftEdge) },
  { match: /^Firefox/i, icon: fromSimple(siFirefoxbrowser) },
  { match: /^Safari/i, icon: fromSimple(siSafari) },
  { match: /^Samsung/i, icon: fromSimple(siSamsung) },
  { match: /^WeChat|MicroMessenger/i, icon: fromSimple(siWechat) },
  { match: /^Chrome|Chromium/i, icon: fromSimple(siGooglechrome) },
]

const FALLBACK: Record<BrandIconKind, BrandIconDef> = {
  os: fromMdi(mdiLaptop),
  browser: fromMdi(mdiWeb),
}

/** Resolve a monochrome SVG path for an OS or browser label from ua-parser. */
export function resolveBrandIcon(kind: BrandIconKind, label: string): BrandIconDef {
  const rules = kind === 'os' ? OS_RULES : BROWSER_RULES
  const text = label.trim()
  for (const rule of rules) {
    if (rule.match.test(text)) return rule.icon
  }
  return FALLBACK[kind]
}
