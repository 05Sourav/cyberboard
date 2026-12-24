'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'

export function Header() {
  const pathname = usePathname()

  const isJobs = pathname === '/' || pathname.startsWith('/jobs')
  const isEmployers = pathname === '/employers'

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white border-b border-[#D8E0E6]">
      <div className="h-16 max-w-7xl mx-auto px-3 sm:px-8 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 sm:gap-6 min-w-0">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <Image
              src="/logo.png"
              alt="Secruit"
              width={32}
              height={32}
              className="w-8 h-8 shrink-0"
              priority
            />
            <span className="font-semibold text-[20px] tracking-tight text-[#0F1F2A] hidden sm:inline">
              Secruit
            </span>
          </Link>
          <nav className="flex items-center gap-3 sm:gap-5 text-[13px] sm:text-[14px]">
            <Link
              href="/"
              className={`whitespace-nowrap transition-colors pb-[18px] pt-[18px] border-b-2 ${
                isJobs
                  ? 'text-[#0F1F2A] font-medium border-[#1B4F8F]'
                  : 'text-[#58697A] hover:text-[#0F1F2A] border-transparent'
              }`}
            >
              Jobs
            </Link>
            <Link
              href="/employers"
              className={`whitespace-nowrap transition-colors pb-[18px] pt-[18px] border-b-2 ${
                isEmployers
                  ? 'text-[#0F1F2A] font-medium border-[#1B4F8F]'
                  : 'text-[#58697A] hover:text-[#0F1F2A] border-transparent'
              }`}
            >
              For employers
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Link
            href="/employers"
            className="inline-flex items-center gap-1 sm:gap-1.5 bg-[#1B4F8F] text-white text-[13px] sm:text-[14px] font-medium px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-[6px] hover:bg-[#153e70] transition-colors whitespace-nowrap shrink-0"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className="shrink-0 w-3.5 h-3.5 sm:w-4 sm:h-4">
              <path d="M8 2a.75.75 0 01.75.75v4.5h4.5a.75.75 0 010 1.5h-4.5v4.5a.75.75 0 01-1.5 0v-4.5h-4.5a.75.75 0 010-1.5h4.5v-4.5A.75.75 0 018 2z" />
            </svg>
            Post a job
          </Link>
        </div>
      </div>
    </header>
  )
}

