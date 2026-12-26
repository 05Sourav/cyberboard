import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { createServerClient, fetchAllPages } from '@/lib/supabase'
import { JobCard } from '@/components/JobCard'
import { FeaturedBlock } from '@/components/FeaturedBlock'
import { BrowseLinks } from '@/components/BrowseLinks'
import { dedupeJobs } from '@/lib/utils'
import { attachActivePromotionsOnly, partitionPromotedJobs } from '@/lib/promotions'
import { Job } from '@/lib/types'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ country: string }>
}

function formatCountryName(param: string): string {
  const decoded = decodeURIComponent(param).replace(/-/g, ' ')
  return decoded
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country } = await params
  const formatted = formatCountryName(country)
  const supabase = createServerClient()

  const { count } = await supabase
    .from('jobs')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')
    .contains('countries', [formatted])

  const jobCount = count || 0
  const isIndexed = jobCount >= 5

  return {
    title: `Cybersecurity Jobs in ${formatted}`,
    description: `Browse ${jobCount} cybersecurity roles currently open in ${formatted}. Filter by specialization, seniority, and salary.`,
    alternates: {
      canonical: `/jobs/country/${country}`,
    },
    robots: {
      index: isIndexed,
      follow: true,
    },
  }
}

export default async function CountryJobsPage({ params }: Props) {
  const { country } = await params
  const formatted = formatCountryName(country)
  const supabase = createServerClient()

  const rawJobs = await fetchAllPages<Job>(async (from, to) => {
    const { data, error } = await supabase
      .from('jobs')
      .select('*, companies!inner(id, slug, name, domain, logo_url, hq_country, created_at, blocked), promotions(id, tier, highlight, starts_at, ends_at)')
      .eq('status', 'active')
      .eq('companies.blocked', false)
      .contains('countries', [formatted])
      .order('first_seen', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
    return { data: data as unknown as Job[] | null, error }
  })

  const jobs: Job[] = attachActivePromotionsOnly(dedupeJobs(rawJobs))
  const { pinnedJobs, regularJobs } = partitionPromotedJobs(jobs, (items) =>
    [...items].sort(() => Math.random() - 0.5)
  )

  return (
    <>
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col w-full">
      <div className="mb-6">
        <Link href="/" className="text-[13px] text-[#1B4F8F] hover:underline font-mono">
          ← Back to all jobs
        </Link>
      </div>

      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <span className="font-mono text-[11px] text-[#58697A] uppercase tracking-wider">
            Location Directory
          </span>
        </div>
        <h1 className="text-[28px] sm:text-[34px] font-bold text-[#0F1F2A] tracking-tight">
          Cybersecurity Jobs in {formatted}
        </h1>
        <p className="text-[14px] text-[#58697A] mt-1">
          {jobs.length} cybersecurity {jobs.length === 1 ? 'role' : 'roles'} currently open in {formatted}.
        </p>
        <div className="mt-4">
          <Link
            href={`/?country=${encodeURIComponent(formatted)}`}
            className="inline-flex items-center gap-1.5 bg-white border border-[#D8E0E6] text-[#0F1F2A] hover:border-[#1B4F8F] hover:text-[#1B4F8F] rounded-[6px] px-3.5 py-2 text-[13px] font-medium transition-colors shadow-xs"
          >
            <span>Filter by role, level or remote</span>
          </Link>
        </div>
      </div>

      <FeaturedBlock jobs={pinnedJobs} />

      <div className="space-y-2">
        {jobs.length === 0 ? (
          <div className="bg-white border border-[#D8E0E6] rounded-xl p-8 text-center text-[#58697A]">
            No roles currently open specifically in {formatted}.{' '}
            <Link href="/" className="text-[#1B4F8F] underline">
              Browse all open positions
            </Link>
          </div>
        ) : (
          regularJobs.map((job) => <JobCard key={job.id} job={job} />)
        )}
      </div>
    </div>
    <BrowseLinks />
    </>
  )
}
