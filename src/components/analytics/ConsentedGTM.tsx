'use client'

import { useEffect } from 'react'

export const GTM_ID = 'GTM-MPR46TV7'

export default function ConsentedGTM() {
  useEffect(() => {
    if (document.getElementById('gtm-script')) return
    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    const script = document.createElement('script')
    script.id = 'gtm-script'
    script.async = true
    script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`
    document.head.appendChild(script)
  }, [])

  return null
}
