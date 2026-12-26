import { redirect } from 'next/navigation'
import { verifyAdminSession } from '@/lib/admin-auth'
import { createServerClient, fetchAllPages } from '@/lib/supabase'
import { AdminDashboardClient } from './AdminDashboardClient'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const auth = await verifyAdminSession()
  if (!auth.authorized) {
    redirect('/admin/login')
  }

  const supabase = createServerClient()

  // 1. Fetch companies
  const companies = await fetchAllPages<{
    id: string
    name: string
    slug: string
    ats: string
    domain: string | null
    blocked: boolean
  }>((from, to) =>
    supabase
      .from('companies')
      .select('id, name, slug, ats, domain, blocked')
      .order('name', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
  )

  // 1b. Fetch active jobs for employer count & promotion selector
  const activeJobs = await fetchAllPages<{
    id: string
    company_id: string
    title: string
    location: string | null
  }>((from, to) =>
    supabase
      .from('jobs')
      .select('id, company_id, title, location')
      .eq('status', 'active')
      .order('title', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
  )
  const companiesWithActiveJobs = new Set(activeJobs.map((j) => j.company_id)).size

  // 2. Fetch promotions (admin server-only query)
  const { data: promotions } = await supabase
    .from('promotions')
    .select('id, company_id, job_id, tier, highlight, starts_at, ends_at, price_cents, currency, contact_email, notes, report_token, companies(name), jobs(title)')
    .order('starts_at', { ascending: false })

  // 3. Fetch pending removals
  const { data: removals } = await supabase
    .from('removal_requests')
    .select('id, company_name, contact_email, message, status, created_at')
    .eq('status', 'open')
    .order('created_at', { ascending: false })

  // 4. Fetch last pipeline run
  const { data: runs } = await supabase
    .from('pipeline_runs')
    .select('*')
    .order('started_at', { ascending: false })
    .limit(1)

  return (
    <AdminDashboardClient
      adminEmail={auth.email || 'Admin'}
      companies={companies}
      activeJobs={activeJobs}
      companiesWithActiveJobs={companiesWithActiveJobs}
      promotions={promotions || []}
      removals={removals || []}
      lastRun={runs && runs.length > 0 ? runs[0] : null}
    />
  )
}
