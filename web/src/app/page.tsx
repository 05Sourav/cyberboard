import React, { Suspense } from 'react'
import type { Metadata } from 'next'
import { getActiveJobBoardData } from '@/lib/jobs-data'
import { JobsBoardClient } from '@/components/JobsBoardClient'
import { BrowseLinks } from '@/components/BrowseLinks'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { total, companyCount } = await getActiveJobBoardData()
  return {
    ...(total > 0
      ? {
          description: `Secruit is a cybersecurity job board listing ${total} open roles from ${companyCount} company career pages.`,
        }
      : {}),
    alternates: {
      canonical: '/',
    },
  }
}

export default async function HomePage() {
  const data = await getActiveJobBoardData()
  const initialSeed = Math.random()

  return (
    <>
      <Suspense fallback={<div className="p-12 text-center text-[#58697A]">Loading cybersecurity roles...</div>}>
        <JobsBoardClient
          initialJobs={data.jobs}
          initialCountryCounts={data.countryCounts}
          initialSeed={initialSeed}
        />
      </Suspense>
      <BrowseLinks />
    </>
  )
}
