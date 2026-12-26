import { unstable_cache } from 'next/cache'
import { createServerClient, fetchAllPages, isSupabaseConfigured } from './supabase'
import { computeBoardStats, BoardStats } from './utils'
import { attachActivePromotionsOnly } from './promotions'
import { Job } from './types'

export const JOB_CARD_SELECT =
  'id, company_id, title, location, countries, work_mode, worldwide, probably_worldwide, category, level, salary_min, salary_max, salary_currency, salary_text, posted_at, first_seen, companies!inner(id, slug, name, domain, logo_url, hq_country, created_at), promotions(id, tier, highlight, starts_at, ends_at)'

async function fetchUncachedActiveJobs(): Promise<BoardStats<Job>> {
  if (!isSupabaseConfigured()) {
    return { jobs: [], total: 0, companyCount: 0, countryCounts: {} }
  }

  try {
    const supabase = createServerClient()
    const allData = await fetchAllPages<Job>(async (from, to) => {
      const { data, error } = await supabase
        .from('jobs')
        .select(JOB_CARD_SELECT)
        .eq('status', 'active')
        .eq('companies.blocked', false)
        .order('first_seen', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
      return { data: data as unknown as Job[] | null, error }
    })

    return computeBoardStats(attachActivePromotionsOnly(allData))
  } catch (e) {
    console.warn('Supabase query failed in getActiveJobBoardData:', e)
    return { jobs: [], total: 0, companyCount: 0, countryCounts: {} }
  }
}

/**
 * Cached active job board data (60s TTL).
 * Dedupe and stats are computed once per cache refresh and shared by /, /api/jobs, and /employers.
 */
export const getActiveJobBoardData = unstable_cache(
  fetchUncachedActiveJobs,
  ['active-job-board-data-v1'],
  { revalidate: 60, tags: ['jobs'] }
)
