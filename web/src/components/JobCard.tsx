import React from 'react'
import Link from 'next/link'
import { Job } from '@/lib/types'
import { formatSalary, timeAgo, isNew } from '@/lib/utils'
import { LAUNCH_DATE } from '@/config/site'
import { CompanyLogo } from '@/components/CompanyLogo'
import { ApplyLink } from '@/components/ApplyLink'
import { filterActivePromotions } from '@/lib/promotions'

interface JobCardProps {
  job: Job
  isFeatured?: boolean
}

export function JobCard({ job, isFeatured }: JobCardProps) {
  const promo = filterActivePromotions(job.promotions)[0]
  const hasPromotion = Boolean(promo || isFeatured)
  const isSuperFeatured = Boolean(promo?.tier === 'featured_plus' || promo?.highlight || isFeatured)
  const salaryBadge = formatSalary(
    job.salary_min,
    job.salary_max,
    job.salary_currency,
    job.salary_text
  )
  const isJobNew = isNew(job.first_seen, LAUNCH_DATE, job.companies?.created_at)
  const displayTimestamp = job.posted_at || job.first_seen

  // Container styling based on promotion tier
  let containerClasses =
    'bg-white border border-[#D8E0E6] rounded-[6px] p-3 md:p-4 mb-2 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4 hover:border-[#1B4F8F] transition-all'

  if (isSuperFeatured) {
    if (promo?.highlight) {
      containerClasses =
        'bg-[#FFF4EC] border border-[#C2410C] rounded-[6px] p-3 md:p-4 mb-2 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4 hover:border-[#9A3412] transition-all'
    } else {
      containerClasses =
        'bg-[#FFFAF5] border border-[#E8B99E] rounded-[6px] p-3 md:p-4 mb-2 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4 hover:border-[#C2410C] transition-all'
    }
  }

  return (
    <div className={containerClasses}>
      <div className="flex items-start md:items-center gap-2.5 md:gap-3.5 min-w-0 flex-1">
        {/* Company logo */}
        <CompanyLogo
          name={job.companies?.name || 'SR'}
          slug={job.companies?.slug}
          domain={job.companies?.domain}
          size="md"
          featured={Boolean(isSuperFeatured)}
        />

        <div className="min-w-0 flex-1">
          {/* Job title & link */}
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[16px] leading-snug md:leading-normal font-semibold text-[#0F1F2A] hover:text-[#1B4F8F] transition-colors line-clamp-2 md:line-clamp-none md:truncate">
              <ApplyLink
                jobId={job.id}
                companySlug={job.companies?.slug || ''}
                sponsored={hasPromotion}
              >
                {job.title}
              </ApplyLink>
            </h3>
          </div>

          {/* Company & Location */}
          <div className="text-[13px] md:text-[14px] text-[#58697A] mt-0.5 truncate md:whitespace-normal">
            {job.companies?.slug ? (
              <Link
                href={`/companies/${job.companies.slug}`}
                className="hover:underline font-medium text-[#0F1F2A]"
              >
                {job.companies.name}
              </Link>
            ) : (
              <span className="font-medium text-[#0F1F2A]">{job.companies?.name || 'Cybersecurity Team'}</span>
            )}
            <span className="mx-1 text-[#D8E0E6]">·</span>
            <span>{job.location || job.work_mode}</span>
          </div>

          {/* Tag Chips */}
          <div className="flex flex-wrap items-center gap-1 md:gap-1.5 mt-1.5 md:mt-2.5">
            <span className="font-mono text-[11px] px-1.5 md:px-2 py-0.5 rounded bg-[#F3F6F8] text-[#0F1F2A] border border-[#D8E0E6]/60">
              {job.category}
            </span>
            <span className="font-mono text-[11px] px-1.5 md:px-2 py-0.5 rounded bg-[#F3F6F8] text-[#0F1F2A] border border-[#D8E0E6]/60">
              {job.work_mode}
            </span>
            {job.probably_worldwide && (
              <span className="font-mono text-[11px] px-1.5 md:px-2 py-0.5 rounded bg-white text-[#58697A] border border-[#D8E0E6]">
                Probably worldwide
              </span>
            )}
            <span className="font-mono text-[11px] px-1.5 md:px-2 py-0.5 rounded bg-[#F3F6F8] text-[#0F1F2A] border border-[#D8E0E6]/60">
              {job.level}
            </span>

            {/* Salary Chip (desktop inline; mobile moves to bottom row left of Apply) */}
            {salaryBadge ? (
              <span className="hidden md:inline-block font-mono text-[11px] px-2 py-0.5 rounded bg-[#EBF7F0] text-[#0B7A4B] border border-[#BCE3CC] font-semibold">
                {salaryBadge}
              </span>
            ) : (
              <span className="hidden md:inline-block font-mono text-[11px] text-[#58697A] ml-0.5">
                Salary not disclosed
              </span>
            )}

            {/* Badges */}
            {hasPromotion && (
              <span className="order-first md:order-none font-mono text-[10px] tracking-normal md:tracking-wider px-1.5 py-0.5 rounded bg-[#FFF4EC] text-[#C2410C] border border-[#FCD9BD] font-semibold uppercase">
                FEATURED
              </span>
            )}
            {isJobNew && !hasPromotion && (
              <span className="order-first md:order-none font-mono text-[10px] tracking-normal md:tracking-wider px-1.5 py-0.5 rounded bg-[#EBF5FF] text-[#1B4F8F] font-semibold uppercase">
                NEW
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right side / Bottom row: Salary (mobile) + Timestamp & Apply action */}
      <div className="flex items-center justify-between md:justify-end gap-2 md:gap-4 shrink-0 pt-0 border-t-0">
        <div className="flex items-center gap-2 min-w-0">
          {salaryBadge ? (
            <span className="md:hidden font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#EBF7F0] text-[#0B7A4B] border border-[#BCE3CC] font-semibold truncate">
              {salaryBadge}
            </span>
          ) : (
            <span className="md:hidden font-mono text-[11px] text-[#58697A] truncate">
              Salary not disclosed
            </span>
          )}
          {displayTimestamp ? (
            <span className="font-mono text-[11px] md:text-[12px] text-[#58697A] whitespace-nowrap">
              {timeAgo(displayTimestamp)}
            </span>
          ) : null}
        </div>
        <ApplyLink
          jobId={job.id}
          companySlug={job.companies?.slug || ''}
          sponsored={hasPromotion}
          className="bg-[#1B4F8F] text-white px-3 py-1.5 min-h-[36px] md:min-h-0 md:px-4 md:py-2 rounded-[4px] text-[13px] md:text-[14px] font-medium hover:bg-[#153e70] transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shadow-sm"
        >
          <span>Apply</span>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
            <path d="M4 12L12 4M12 4H6M12 4V10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </ApplyLink>
      </div>
    </div>
  )
}
