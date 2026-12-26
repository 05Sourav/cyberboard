import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase'
import { computeBoardStats } from '@/lib/utils'
import { getActiveJobBoardData, JOB_CARD_SELECT } from '@/lib/jobs-data'
import { attachActivePromotionsOnly } from '@/lib/promotions'
import { Job } from '@/lib/types'

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)

  const q = searchParams.get('q') || ''
  const country = searchParams.get('country') || ''
  const includeRemote = searchParams.get('remote') !== 'false'
  const categories = searchParams.getAll('category')
  const levels = searchParams.getAll('level')
  const workModes = searchParams.getAll('mode')
  const posted = searchParams.get('posted') || ''
  const salaryOnly = searchParams.get('salary') === '1'
  const sort = searchParams.get('sort') || 'newest'

  const hasFilters =
    Boolean(q) ||
    (Boolean(country) && country !== 'Anywhere') ||
    categories.length > 0 ||
    levels.length > 0 ||
    workModes.length > 0 ||
    Boolean(posted) ||
    salaryOnly ||
    sort === 'salary'

  if (!hasFilters) {
    const data = await getActiveJobBoardData()
    return NextResponse.json(
      {
        jobs: data.jobs,
        total: data.total,
        companyCount: data.companyCount,
        countryCounts: data.countryCounts,
      },
      { headers: CACHE_HEADERS }
    )
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = createServerClient()

      const buildQuery = () => {
        let q2 = supabase
          .from('jobs')
          .select(JOB_CARD_SELECT)
          .eq('status', 'active')
          .eq('companies.blocked', false)

        if (q) {
          q2 = q2.or(`title.ilike.%${q}%,location.ilike.%${q}%,department.ilike.%${q}%`)
        }

        if (country && country !== 'Anywhere') {
          if (includeRemote) {
            q2 = q2.or(
              `countries.cs.{${country}},and(work_mode.eq.Remote,or(worldwide.eq.true,probably_worldwide.eq.true))`
            )
          } else {
            q2 = q2.contains('countries', [country])
          }
        }

        if (categories.length > 0) q2 = q2.in('category', categories)
        if (levels.length > 0) q2 = q2.in('level', levels)
        if (workModes.length > 0) q2 = q2.in('work_mode', workModes)

        if (posted) {
          const days = posted === '1d' ? 1 : posted === '3d' ? 3 : posted === '7d' ? 7 : 30
          const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
          q2 = q2.gte('first_seen', cutoff)
        }

        if (salaryOnly) {
          q2 = q2.or('salary_min.not.is.null,salary_text.not.is.null')
        }

        if (sort === 'salary') {
          q2 = q2.order('salary_min', { ascending: false, nullsFirst: false })
        } else {
          q2 = q2.order('first_seen', { ascending: false })
        }

        return q2.order('id', { ascending: true })
      }

      const CHUNK = 1000
      let allData: Job[] = []
      let from = 0
      while (true) {
        const { data, error } = await buildQuery().range(from, from + CHUNK - 1)
        if (error) throw error
        if (!data || data.length === 0) break
        allData = allData.concat(data as unknown as Job[])
        if (data.length < CHUNK) break
        from += CHUNK
      }

      const stats = computeBoardStats(attachActivePromotionsOnly(allData))

      return NextResponse.json(
        {
          jobs: stats.jobs,
          total: stats.total,
          companyCount: stats.companyCount,
          countryCounts: stats.countryCounts,
        },
        { headers: CACHE_HEADERS }
      )
    } catch (e) {
      console.warn('Supabase query failed:', e)
    }
  }

  return NextResponse.json(
    {
      jobs: [],
      total: 0,
      companyCount: 0,
      countryCounts: {},
    },
    { headers: CACHE_HEADERS }
  )
}
