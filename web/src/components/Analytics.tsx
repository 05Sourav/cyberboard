'use client'

import React from 'react'
import Script from 'next/script'
import { usePathname } from 'next/navigation'

const EXCLUDED_PREFIXES = ['/admin', '/report', '/remove']

export function Analytics() {
  const pathname = usePathname()
  const websiteId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID

  if (!websiteId) {
    return null
  }

  if (pathname && EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }

  return (
    <Script
      src="https://cloud.umami.is/script.js"
      data-website-id={websiteId}
      data-domains="secruit.co"
      data-do-not-track="true"
      strategy="afterInteractive"
    />
  )
}
