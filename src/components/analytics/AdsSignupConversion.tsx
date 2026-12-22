'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { trackGoogleAdsSignup } from '@/lib/analytics'

export default function AdsSignupConversion() {
  const { data } = useSession()

  useEffect(() => {
    const user = data?.user as { adsSignup?: boolean } | undefined
    if (!user?.adsSignup) return
    if (sessionStorage.getItem('ads_signup_fired')) return
    sessionStorage.setItem('ads_signup_fired', '1')
    trackGoogleAdsSignup()
  }, [data])

  return null
}
