'use client'

import React from 'react'
import { makeClickToken } from '@/lib/click-token'

interface ApplyLinkProps {
  jobId: string
  companySlug: string
  sponsored?: boolean
  className?: string
  children: React.ReactNode
}

export function ApplyLink({
  jobId,
  companySlug,
  sponsored = false,
  className,
  children,
}: ApplyLinkProps) {
  const baseHref = `/go/${jobId}`

  const attachToken = (el: HTMLAnchorElement) => {
    el.href = `${baseHref}?v=${makeClickToken(jobId)}`
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (e.nativeEvent.isTrusted) {
      attachToken(e.currentTarget)
    }
  }

  const handleAuxClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.nativeEvent.isTrusted) {
      attachToken(e.currentTarget)
    }
  }

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.nativeEvent.isTrusted) {
      attachToken(e.currentTarget)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>) => {
    if (e.nativeEvent.isTrusted && (e.key === 'Enter' || e.key === ' ')) {
      attachToken(e.currentTarget)
    }
  }

  return (
    <a
      href={baseHref}
      target="_blank"
      rel={sponsored ? 'nofollow noopener sponsored' : 'nofollow noopener'}
      data-umami-event="apply_click"
      data-umami-event-company={companySlug}
      className={className}
      onPointerDown={handlePointerDown}
      onAuxClick={handleAuxClick}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {children}
    </a>
  )
}
