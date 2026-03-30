type BrowserSignal = {
  label: string
  weight: number
}

type IpApiResponse = {
  ip?: string
  is_abuser?: boolean
  is_bogon?: boolean
  is_crawler?: boolean
  is_proxy?: boolean
  is_tor?: boolean
  is_vpn?: boolean
  asn?: {
    type?: string
  }
  company?: {
    type?: string
  }
  location?: {
    country?: string
  }
}

type BrowserAssessment = {
  signals: BrowserSignal[]
  requiresChallenge: boolean
}

export type VisitorAssessment = {
  browser: BrowserAssessment
  ip: string | null
  country: string | null
  networkLabel: 'clear' | 'pending' | 'challenged'
  reasons: string[]
  requiresChallenge: boolean
}

const IP_INTEL_ENDPOINT =
  import.meta.env.VITE_IP_INTEL_ENDPOINT?.trim() || 'https://api.ipapi.is/'

function pushSignal(
  signals: BrowserSignal[],
  condition: boolean,
  label: string,
  weight: number,
) {
  if (condition) {
    signals.push({ label, weight })
  }
}

function collectBrowserSignals(): BrowserAssessment {
  const signals: BrowserSignal[] = []
  const userAgent = navigator.userAgent.toLowerCase()
  const pluginsLength =
    'plugins' in navigator && navigator.plugins ? navigator.plugins.length : 0
  const hardwareConcurrency = navigator.hardwareConcurrency ?? 0
  const languages = navigator.languages ?? []

  pushSignal(signals, navigator.webdriver === true, 'webdriver flag', 45)
  pushSignal(
    signals,
    /(headless|phantom|selenium|puppeteer|playwright|crawler|spider|bot\b)/.test(
      userAgent,
    ),
    'headless user-agent',
    48,
  )
  pushSignal(signals, pluginsLength === 0, 'empty plugin list', 18)
  pushSignal(signals, languages.length === 0, 'empty languages', 18)
  pushSignal(signals, hardwareConcurrency === 0, 'no cpu cores exposed', 12)
  pushSignal(
    signals,
    window.outerWidth === 0 || window.outerHeight === 0,
    'zero outer window',
    24,
  )

  const canvas = document.createElement('canvas')
  const gl =
    canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
  pushSignal(signals, !gl, 'webgl unavailable', 16)

  const totalWeight = signals.reduce((sum, signal) => sum + signal.weight, 0)

  return {
    signals,
    requiresChallenge: totalWeight >= 45,
  }
}

async function fetchIpIntel(signal: AbortSignal) {
  const response = await fetch(IP_INTEL_ENDPOINT, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Unable to fetch IP intelligence')
  }

  return (await response.json()) as IpApiResponse
}

function networkReasons(data: IpApiResponse) {
  const reasons: string[] = []

  if (data.is_abuser) {
    reasons.push('ip blacklist hit')
  }

  if (data.is_vpn) {
    reasons.push('public vpn detected')
  }

  if (data.is_proxy) {
    reasons.push('proxy relay detected')
  }

  if (data.is_tor) {
    reasons.push('tor exit node detected')
  }

  if (data.is_crawler) {
    reasons.push('crawler network detected')
  }

  if (data.is_bogon) {
    reasons.push('bogon address space')
  }

  if (data.asn?.type === 'hosting' || data.company?.type === 'hosting') {
    reasons.push('hosting network fingerprint')
  }

  return reasons
}

export async function evaluateVisitor(): Promise<VisitorAssessment> {
  const browser = collectBrowserSignals()
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 4500)

  try {
    const network = await fetchIpIntel(controller.signal)
    const browserReasons = browser.signals.map((signal) => signal.label)
    const networkRiskReasons = networkReasons(network)
    const requiresChallenge =
      browser.requiresChallenge ||
      networkRiskReasons.some(
        (reason) => reason !== 'hosting network fingerprint',
      )

    return {
      browser,
      ip: network.ip ?? null,
      country: network.location?.country ?? null,
      networkLabel: requiresChallenge ? 'challenged' : 'clear',
      reasons: [...browserReasons, ...networkRiskReasons],
      requiresChallenge,
    }
  } catch {
    return {
      browser,
      ip: null,
      country: null,
      networkLabel: 'challenged',
      reasons: [...browser.signals.map((signal) => signal.label), 'network lookup unavailable'],
      requiresChallenge: true,
    }
  } finally {
    window.clearTimeout(timeout)
  }
}
