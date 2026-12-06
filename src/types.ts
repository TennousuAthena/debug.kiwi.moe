export type LoadState = 'idle' | 'loading' | 'ok' | 'fail'

export interface IpRecord {
  ip: string
  location: string
  source: string
  org?: string
}

/** One public egress address and the probes that observed it. */
export interface IpExit {
  ip: string
  location: string
  sources: string[]
}

export interface DualStackIp {
  family: 'IPv4' | 'IPv6'
  status: LoadState
  /** Primary egress: the address seen by the most probes. */
  ip: string | null
  location: string
  message: string
  /** Every distinct egress address, primary first. */
  exits: IpExit[]
}

export interface IpProviderResult {
  name: string
  region: '国内' | '国际'
  status: LoadState
  ip: string | null
  detail: string
  rawSource?: string
}

export interface StunProbeResult {
  host: string
  label: string
  status: LoadState
  ip: string | null
  country: string
  countryCode: string
  flag: string
  geo: string
}

export interface DnsRecord {
  label: string
  resolver: string
  status: LoadState
  result: string
  detail?: string
}

/** One DNS egress / leak-test resolver IP with geolocation. */
export interface DnsEgressRecord {
  ip: string
  countryCode: string
  flag: string
  geo: string
  source: string
  status: LoadState
}

/** Compact mainland / international DNS egress summary. */
export interface DnsEgressSummary {
  region: '内地' | '国际'
  status: LoadState
  ip: string | null
  flag: string
  geo: string
  source: string
  message?: string
}

export interface WarpInfo {
  enabled: boolean
  plus: boolean
  colo?: string
  gateway?: boolean
}

export interface ThreatScoreInfo {
  score: number | null
  status: LoadState
  message?: string
}

export interface BrowserInfo {
  os: string
  browser: string
  userAgent: string
  cookie: boolean
  javascript: string
  localStorage: boolean
  webp: boolean
  webgl: string
  webrtc: string
  wasm: string
  serviceWorker: string
  gpu: string
}

export interface BrowserDetailInfo extends BrowserInfo {
  platform: string
  vendor: string
  language: string
  languages: string
  timezone: string
  timezoneOffset: string
  timestamp: string
  timestampISO: string
  screen: string
  viewport: string
  colorDepth: string
  devicePixelRatio: string
  hardwareConcurrency: string
  deviceMemory: string
  maxTouchPoints: string
  online: string
  cookieEnabled: string
  pdfViewer: string
  flash: string
  activeX: string
  connection: string
  doNotTrack: string
}

export interface PopProbe {
  name: string
  label: string
  url: string
  status: LoadState
  pop: string
  rtt: number | null
}

export interface DomainProbe {
  name: string
  url: string
  region: '国内' | '国际'
  status: LoadState
  rtt: number | null
  message: string
}

export interface SpeedSample {
  mbps: number | null
  status: LoadState
  /** Actual bytes received. */
  bytes: number
  /** Requested sample size (e.g. 2e6 or 104857600). */
  requestedBytes?: number
  durationMs: number
}
