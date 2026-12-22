'use client'

import { useEffect, useState } from 'react'
import { getAnalyticsConsent } from '@/lib/analytics-consent'

export const GTM_ID = 'GTM-MPR46TV7'

export default function ConsentedGTM() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const sync = () => setEnabled(getAnalyticsConsent() === 'accepted')
    sync()
    window.addEventListener('analytics-consent-changed', sync)
    return () => window.removeEventListener('analytics-consent-changed', sync)
  }, [])

  useEffect(() => {
    if (!enabled) return
    if (document.getElementById('gtm-script')) return

    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })

    const script = document.createElement('script')
    script.id = 'gtm-script'
    script.async = true
    script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`
    document.head.appendChild(script)
  }, [enabled])

  return null
}
