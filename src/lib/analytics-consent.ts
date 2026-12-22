export const ANALYTICS_CONSENT_KEY = 'analytics_consent'

export type AnalyticsConsent = 'accepted' | 'essential'

export function getAnalyticsConsent(): AnalyticsConsent | null {
  if (typeof window === 'undefined') return null
  const value = localStorage.getItem(ANALYTICS_CONSENT_KEY)
  return value === 'accepted' || value === 'essential' ? value : null
}

export function hasAnalyticsConsent(): boolean {
  return getAnalyticsConsent() === 'accepted'
}

/** @deprecated Use hasAnalyticsConsent — same cookie-banner grant. */
export function hasGoogleAnalyticsConsent(): boolean {
  return hasAnalyticsConsent()
}

export function setAnalyticsConsent(value: AnalyticsConsent): void {
  localStorage.setItem(ANALYTICS_CONSENT_KEY, value)
  const granted = value === 'accepted' ? 'granted' : 'denied'
  const w = window as Window & { gtag?: (...args: unknown[]) => void }
  w.gtag?.('consent', 'update', {
    ad_storage: granted,
    ad_user_data: granted,
    ad_personalization: granted,
    analytics_storage: granted,
  })
  window.dispatchEvent(new Event('analytics-consent-changed'))
}