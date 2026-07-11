export type LoadState = 'idle' | 'loading' | 'ok' | 'fail'

export interface IpRecord {
  ip: string
  location: string
  source: string
  org?: string
}

export interface DnsRecord {
  label: string
  resolver: string
  status: LoadState
  result: string
  detail?: string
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
  flash: string
  webp: boolean
  webgl: string
  webrtc: string
  gpu: string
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
  status: LoadState
  rtt: number | null
  message: string
}

export interface SpeedSample {
  mbps: number | null
  status: LoadState
  bytes: number
  durationMs: number
}
