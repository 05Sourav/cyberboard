'use client'

import React, { useState, useEffect, useRef } from 'react'
import { companyInitials } from '@/lib/utils'
import { COMPANY_DOMAINS } from '@/config/company-domains'

interface CompanyLogoProps {
  name: string
  slug?: string | null
  domain?: string | null
  size?: 'md' | 'lg'
  featured?: boolean
}

export function CompanyLogo({
  name,
  slug,
  domain,
  size = 'md',
  featured = false,
}: CompanyLogoProps) {
  const resolvedDomain = (slug && COMPANY_DOMAINS[slug]) || domain || null
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const src = resolvedDomain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(resolvedDomain)}&sz=128`
    : null

  const failed = Boolean(src && failedSrc === src)

  // Handle images that finished loading (or failed) before React hydrated
  useEffect(() => {
    const img = imgRef.current
    if (!img || !src) return
    if (img.complete && (img.naturalWidth <= 16 || img.naturalHeight <= 16)) {
      const id = requestAnimationFrame(() => setFailedSrc(src))
      return () => cancelAnimationFrame(id)
    }
  }, [src])

  const sizeClasses =
    size === 'lg'
      ? 'w-14 h-14 rounded-xl text-[18px]'
      : 'w-9 h-9 md:w-10 md:h-10 rounded-[6px] text-[12px] md:text-[13px]'

  if (!src || failed) {
    const bgClass = featured ? 'bg-[#13212B]' : 'bg-[#1E293B]'
    return (
      <div
        className={`${sizeClasses} ${bgClass} flex items-center justify-center shrink-0 font-mono font-bold text-white`}
      >
        {companyInitials(name)}
      </div>
    )
  }

  return (
    <div
      className={`${sizeClasses} bg-white border border-[#D8E0E6] p-1.5 flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={`${name} logo`}
        loading="lazy"
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget
          if (naturalWidth <= 16 || naturalHeight <= 16) {
            setFailedSrc(src)
          }
        }}
        onError={() => setFailedSrc(src)}
        className="w-full h-full object-contain"
      />
    </div>
  )
}
