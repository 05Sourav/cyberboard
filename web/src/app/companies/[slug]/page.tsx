import React from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { createServerClient, fetchAllPages } from '@/lib/supabase'
import { JobCard } from '@/components/JobCard'
import { CompanyLogo } from '@/components/CompanyLogo'
import { BrowseLinks } from '@/components/BrowseLinks'
import { dedupeJobs } from '@/lib/utils'
import { attachActivePromotionsOnly } from '@/lib/promotions'
import { Job } from '@/lib/types'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const supabase = createServerClient()
  const { data: company } = await supabase
    .from('companies')
    .select('id, name')
    .eq('slug', slug)
    .eq('blocked', false)
    .maybeSingle()

  if (!company) {
    return { title: 'Company Not Found' }
  }

  const rawJobs = await fetchAllPages<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await supabase
      .from('jobs')
      .select('id, title, location, company_id')
      .eq('company_id', company.id)
      .eq('status', 'active')
      .order('first_seen', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
    return { data: data as Record<string, unknown>[] | null, error }
  })

  const dedupedCount = dedupeJobs(
    rawJobs.map((j) => ({
      ...j,
      companies: company,
    })) as unknown as Job[]
  ).length

  return {
    title: `${company.name} cybersecurity jobs`,
    description: `Open cybersecurity roles at ${company.name} listed directly from their company career page on Secruit.`,
    alternates: {
      canonical: `/companies/${slug}`,
    },
    robots: {
      index: dedupedCount >= 5,
      follow: true,
    },
  }
}

export default async function CompanyPage({ params }: Props) {
  const { slug } = await params
  const supabase = createServerClient()

  // 1. Fetch company
  const { data: company } = await supabase
    .from('companies')
    .select('id, name, slug, ats, domain, logo_url, hq_country')
    .eq('slug', slug)
    .eq('blocked', false)
    .maybeSingle()

  if (!company) {
    return notFound()
  }

  // 2. Fetch company active jobs
  const rawJobs = await fetchAllPages<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await supabase
      .from('jobs')
      .select('*, promotions(id, tier, highlight, starts_at, ends_at)')
      .eq('company_id', company.id)
      .eq('status', 'active')
      .order('first_seen', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
    return { data: data as Record<string, unknown>[] | null, error }
  })

  const jobs: Job[] = attachActivePromotionsOnly(dedupeJobs(rawJobs.map((j) => ({
    ...j,
    companies: company,
  })) as unknown as Job[]))

  return (
    <>
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col w-full">
      <div className="mb-6">
        <Link href="/" className="text-[13px] text-[#1B4F8F] hover:underline font-mono">
          ← Back to all jobs
        </Link>
      </div>

      {/* Company Header Card */}
      <div className="bg-white border border-[#D8E0E6] rounded-xl p-5 sm:p-8 mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 shadow-xs">
        <div className="flex items-start sm:items-center gap-4 min-w-0 w-full sm:w-auto flex-1">
          <CompanyLogo
            name={company.name}
            slug={company.slug}
            domain={company.domain}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h1 className="text-[22px] sm:text-[26px] leading-tight font-bold text-[#0F1F2A] break-words">
                {company.name}
              </h1>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#EBF7F0] text-[#0B7A4B] font-semibold shrink-0">
                Verified
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#58697A] mt-1.5 min-w-0">
              {company.domain && (
                <a
                  href={`https://${company.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1B4F8F] underline break-all min-w-0"
                >
                  {company.domain}
                </a>
              )}
              {company.hq_country && (
                <>
                  {company.domain && <span aria-hidden="true">·</span>}
                  <span>HQ: {company.hq_country}</span>
                </>
              )}
              {(company.domain || company.hq_country) && <span aria-hidden="true">·</span>}
              <span className="font-mono uppercase text-[11px]">Synced via {company.ats}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="font-mono text-[13px] text-[#58697A] bg-[#F3F6F8] px-3 py-1.5 rounded border border-[#D8E0E6]">
            {jobs.length} open {jobs.length === 1 ? 'role' : 'roles'}
          </div>
        </div>
      </div>

      {/* Open Roles list */}
      <div>
        <h2 className="text-[18px] font-bold text-[#0F1F2A] mb-4">
          Current Open Positions at {company.name}
        </h2>
        {jobs.length === 0 ? (
          <div className="bg-white border border-[#D8E0E6] rounded-xl p-8 text-center text-[#58697A]">
            No roles currently open at {company.name}. Check back soon or browse all positions.
          </div>
        ) : (
          <div className="space-y-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </div>
    </div>
    <BrowseLinks />
    </>
  )
}
