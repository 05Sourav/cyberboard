import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { siteConfig } from '@/config/site'
import { createServerClient, fetchAllPages, isSupabaseConfigured } from '@/lib/supabase'
import { computePromotionWindow } from '@/lib/report'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Promotion Report',
  robots: {
    index: false,
    follow: false,
  },
}

interface PromotionRow {
  id: string
  company_id: string
  job_id: string | null
  tier: string
  highlight: boolean
  starts_at: string
  ends_at: string
  companies: { name: string } | { name: string }[] | null
  jobs: { title: string } | { title: string }[] | null
}

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] || null : value
}

function ReportErrorState({ message }: { message: string }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-10 flex flex-col gap-6">
      <Link href="/" className="text-[13px] text-[#1B4F8F] hover:underline font-mono">
        ← Secruit
      </Link>
      <div className="bg-white border border-[#D8E0E6] rounded-xl p-8 shadow-xs">
        <h1 className="text-[22px] font-bold text-[#0F1F2A]">Report temporarily unavailable</h1>
        <p className="text-[14px] text-[#58697A] mt-2 leading-relaxed">{message}</p>
        <a
          href={`mailto:${siteConfig.emails.employers}?subject=Assistance%20with%20Promotion%20Report`}
          className="inline-block mt-4 text-[13px] font-semibold text-[#1B4F8F] hover:underline"
        >
          Contact Placement Desk →
        </a>
      </div>
    </div>
  )
}

export default async function EmployerReportPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const cleanToken = (token || '').trim()
  if (!cleanToken) {
    notFound()
  }

  if (!isSupabaseConfigured()) {
    return (
      <ReportErrorState message="We could not connect to the reporting database right now. Please try again shortly." />
    )
  }

  const supabase = createServerClient()

  let promo: PromotionRow | null = null
  try {
    const { data, error } = await supabase
      .from('promotions')
      .select('id, company_id, job_id, tier, highlight, starts_at, ends_at, companies(name), jobs(title)')
      .eq('report_token', cleanToken)
      .maybeSingle()

    if (error) {
      throw error
    }
    promo = data as unknown as PromotionRow | null
  } catch (err) {
    console.error('Failed to load promotion report:', err)
    return (
      <ReportErrorState message="We encountered an error loading this promotion report. No click count is shown to avoid displaying inaccurate data." />
    )
  }

  if (!promo) {
    notFound()
  }

  let applyClicks: number | null = null
  let countError = false

  try {
    if (promo.job_id) {
      const { count, error } = await supabase
        .from('verified_apply_clicks')
        .select('id', { count: 'exact', head: true })
        .eq('job_id', promo.job_id)
        .gte('created_at', promo.starts_at)
        .lte('created_at', promo.ends_at)

      if (error) throw error
      applyClicks = count ?? 0
    } else {
      const companyJobs = await fetchAllPages<{ id: string }>((from, to) =>
        supabase
          .from('jobs')
          .select('id')
          .eq('company_id', promo.company_id)
          .order('id', { ascending: true })
          .range(from, to)
      )

      const jobIds = companyJobs.map((j) => j.id)
      if (jobIds.length === 0) {
        applyClicks = 0
      } else {
        let total = 0
        const chunkSize = 200
        for (let i = 0; i < jobIds.length; i += chunkSize) {
          const chunk = jobIds.slice(i, i + chunkSize)
          const { count, error } = await supabase
            .from('verified_apply_clicks')
            .select('id', { count: 'exact', head: true })
            .in('job_id', chunk)
            .gte('created_at', promo.starts_at)
            .lte('created_at', promo.ends_at)

          if (error) throw error
          total += count ?? 0
        }
        applyClicks = total
      }
    }
  } catch (err) {
    console.error('Failed to count verified apply clicks:', err)
    countError = true
  }

  const companyName = unwrapOne(promo.companies)?.name || 'Unknown Employer'
  const roleTitle = promo.job_id ? unwrapOne(promo.jobs)?.title || 'Promoted Role' : 'All roles'
  const windowMeta = computePromotionWindow(promo)

  const statusLabel =
    windowMeta.status === 'active'
      ? 'Placement active'
      : windowMeta.status === 'scheduled'
      ? 'Scheduled'
      : 'Placement ended'

  const statusClass =
    windowMeta.status === 'active'
      ? 'text-[#0B7A4B]'
      : windowMeta.status === 'scheduled'
      ? 'text-[#1B4F8F]'
      : 'text-[#58697A]'

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-10 flex flex-col gap-8">
      <div>
        <Link href="/" className="text-[13px] text-[#1B4F8F] hover:underline font-mono">
          ← Secruit
        </Link>
        <div className="flex items-center gap-3 mt-3">
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FFF4EC] text-[#C2410C] font-bold uppercase border border-[#FCD9BD]">
            {windowMeta.tierLabel} Placement
          </span>
          <span className="text-[12px] text-[#58697A] font-mono">Private report</span>
        </div>
        <h1 className="text-[28px] font-bold text-[#0F1F2A] mt-2">{roleTitle}</h1>
        <p className="text-[14px] text-[#58697A]">
          Employer: <strong className="text-[#0F1F2A]">{companyName}</strong> · Window:{' '}
          {windowMeta.startsLabel} to {windowMeta.endsLabel}
        </p>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-[#D8E0E6] p-5 rounded-xl shadow-xs">
          <div className="text-[12px] font-mono uppercase text-[#58697A] font-semibold">
            Verified Apply Clicks
          </div>
          {countError || applyClicks === null ? (
            <div className="text-[14px] font-medium text-[#C2410C] mt-2">
              Unable to load click count right now. Please refresh shortly.
            </div>
          ) : (
            <>
              <div className="text-[28px] font-bold text-[#1B4F8F] font-mono mt-1">
                {applyClicks.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#58697A] mt-1 font-mono">
                Filtered clicks during the promotion window
              </div>
            </>
          )}
        </div>

        <div className="bg-white border border-[#D8E0E6] p-5 rounded-xl shadow-xs">
          <div className="text-[12px] font-mono uppercase text-[#58697A] font-semibold">
            Days Remaining
          </div>
          <div className="text-[28px] font-bold text-[#0F1F2A] font-mono mt-1">
            {windowMeta.daysRemaining}
          </div>
          <div className={`text-[11px] mt-1 font-mono ${statusClass}`}>{statusLabel}</div>
        </div>
      </div>

      {/* Private Report Info */}
      <div className="bg-white border border-[#D8E0E6] rounded-xl p-6 shadow-xs flex flex-col gap-3">
        <h3 className="text-[16px] font-semibold text-[#0F1F2A]">About this private report</h3>
        <p className="text-[13.5px] text-[#58697A] leading-relaxed">
          This private page shows apply-click counts recorded during your promotion window for{' '}
          {promo.job_id ? 'this role' : `all roles at ${companyName}`}, filtered to exclude bots,
          prefetches, and unverified automated requests. Keep this link private.
        </p>
        <div className="pt-2 flex items-center justify-between border-t border-[#D8E0E6]/50">
          <span className="font-mono text-[11px] text-[#58697A]">
            Need an extension or role swap?
          </span>
          <a
            href={`mailto:${siteConfig.emails.employers}?subject=Assistance%20with%20Promotion%20Report`}
            className="text-[13px] font-semibold text-[#1B4F8F] hover:underline"
          >
            Contact Placement Desk →
          </a>
        </div>
      </div>
    </div>
  )
}
