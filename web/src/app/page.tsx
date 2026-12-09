import React, { Suspense } from 'react'
import type { Metadata } from 'next'
import { getActiveJobBoardData } from '@/lib/jobs-data'
import { JobsBoardClient } from '@/components/JobsBoardClient'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { total, companyCount } = await getActiveJobBoardData()
  if (total > 0) {
    return {
      description: `Browse ${total} open cybersecurity roles from ${companyCount} verified security teams, checked daily and updated directly from company ATS boards.`,
    }
  }
  return {}
}

export default async function HomePage() {
  const data = await getActiveJobBoardData()
  const initialSeed = Math.random()

  return (
    <Suspense fallback={<div className="p-12 text-center text-[#58697A]">Loading cybersecurity roles...</div>}>
      <JobsBoardClient
        initialJobs={data.jobs}
        initialCountryCounts={data.countryCounts}
        initialSeed={initialSeed}
      />
    </Suspense>
  )
}
