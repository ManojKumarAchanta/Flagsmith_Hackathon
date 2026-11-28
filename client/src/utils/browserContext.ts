export interface SupportedLocation {
  country: string
  region: string
  language: string
}

export const SUPPORTED_LOCATIONS: readonly SupportedLocation[] = [
  { country: 'India', region: 'IN', language: 'hi-IN' },
  { country: 'United States', region: 'US', language: 'en-US' },
  { country: 'South Korea', region: 'KR', language: 'ko-KR' },
  { country: 'Japan', region: 'JP', language: 'ja-JP' },
  { country: 'France', region: 'FR', language: 'fr-FR' },
  { country: 'Spain', region: 'ES', language: 'es-ES' },
  { country: 'Brazil', region: 'BR', language: 'pt-BR' },
  { country: 'Mexico', region: 'MX', language: 'es-MX' },
] as const

const TIMEZONE_REGION_MAP: Record<string, string> = {
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Seoul': 'KR',
  'Asia/Tokyo': 'JP',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
}

/** Detects device type automatically from browser user agent and viewport width. */
export function detectBrowserDevice(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent.toLowerCase()
  const width = window.innerWidth
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua) || (width >= 640 && width < 1024 && 'ontouchstart' in window)) {
    return 'tablet'
  }
  if (/mobi|iphone|ipod|android.*mobile|blackberry|iemobile/i.test(ua) || width < 640) {
    return 'mobile'
  }
  return 'desktop'
}

/** Detects the closest supported country/region from browser timezone and locale. */
export function detectBrowserLocation(): SupportedLocation {
  if (typeof Intl !== 'undefined') {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const tzRegion = timeZone ? TIMEZONE_REGION_MAP[timeZone] : undefined
    if (tzRegion) {
      const match = SUPPORTED_LOCATIONS.find((loc) => loc.region === tzRegion)
      if (match) return match
    }
  }

  if (typeof navigator !== 'undefined') {
    const locale = (navigator.language || '').toUpperCase()
    const parts = locale.split('-')
    const langRegion = parts[1]
    if (langRegion) {
      const match = SUPPORTED_LOCATIONS.find((loc) => loc.region === langRegion)
      if (match) return match
    }
  }

  return SUPPORTED_LOCATIONS[1]!
}
