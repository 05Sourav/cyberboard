import type { Metadata } from 'next'
import { getActiveJobBoardData } from '@/lib/jobs-data'
import { EmployersClientView } from './EmployersClientView'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { total, companyCount } = await getActiveJobBoardData()
  return {
    title: 'For Employers — Reach Cybersecurity Engineers Directly',
    description:
      total > 0
        ? `Distribute verified cybersecurity roles directly to practitioners alongside ${total} open roles from ${companyCount} verified security teams.`
        : 'Distribute verified cybersecurity roles directly to active practitioners. Priority placement, weekly telemetry reports, and direct ATS application links.',
  }
}

export default async function EmployersPage() {
  const { total, companyCount } = await getActiveJobBoardData()

  return (
    <EmployersClientView
      activeJobCount={total > 0 ? total : null}
      companyCount={companyCount > 0 ? companyCount : null}
    />
  )
}
