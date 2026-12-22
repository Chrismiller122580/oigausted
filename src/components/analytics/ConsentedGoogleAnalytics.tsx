'use client'

import { useEffect, useState } from 'react'
import { GoogleAnalytics } from '@next/third-parties/google'
import { getAnalyticsConsent } from '@/lib/analytics-consent'
import { GA_MEASUREMENT_ID } from '@/lib/ga-config'

export const GOOGLE_ADS_ID = 'AW-18648901782'

type GtagWindow = Window & { gtag?: (...args: unknown[]) => void }

export default function ConsentedGoogleAnalytics() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const sync = () => {
      setEnabled(getAnalyticsConsent() === 'accepted' && !!GA_MEASUREMENT_ID)
    }

    sync()
    window.addEventListener('analytics-consent-changed', sync)
    return () => window.removeEventListener('analytics-consent-changed', sync)
  }, [])

  useEffect(() => {
    if (!enabled) return
    const w = window as GtagWindow
    const configAds = () => {
      if (typeof w.gtag === 'function') {
        w.gtag('config', GOOGLE_ADS_ID)
        return true
      }
      return false
    }
    if (configAds()) return
    const timer = window.setInterval(() => {
      if (configAds()) window.clearInterval(timer)
    }, 500)
    return () => window.clearInterval(timer)
  }, [enabled])

  if (!enabled || !GA_MEASUREMENT_ID) return null

  return <GoogleAnalytics gaId={GA_MEASUREMENT_ID} />
}
