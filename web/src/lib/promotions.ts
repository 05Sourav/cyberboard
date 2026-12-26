import type { Job, FilterState } from './types'
import { ALL_CATEGORIES, ALL_LEVELS, ALL_WORK_MODES } from './types.ts'
import { dedupeJobs } from './utils.ts'

export interface PartitionedJobs {
  pinnedJobs: Job[]
  regularJobs: Job[]
}

export type FilterGroup =
  | 'country'
  | 'workMode'
  | 'category'
  | 'level'
  | 'posted'
  | 'salaryOnly'

function postedDays(posted: FilterState['posted']): number {
  return posted === '1d' ? 1 : posted === '3d' ? 3 : posted === '7d' ? 7 : 30
}

function matchesSearch(job: Job, q: string): boolean {
  if (!q) return true
  const query = q.toLowerCase()
  const matchTitle = job.title.toLowerCase().includes(query)
  const matchComp = job.companies?.name?.toLowerCase().includes(query)
  const matchLoc = (job.location || '').toLowerCase().includes(query)
  const matchCat = job.category.toLowerCase().includes(query)
  return Boolean(matchTitle || matchComp || matchLoc || matchCat)
}

function matchesCountry(job: Job, country: string, includeRemote: boolean): boolean {
  if (!country || country === 'Anywhere') return true
  const inCountry = job.countries?.includes(country)
  const isRemoteWorldwide =
    includeRemote &&
    job.work_mode === 'Remote' &&
    Boolean(job.worldwide || job.probably_worldwide)
  return Boolean(inCountry || isRemoteWorldwide)
}

function matchesPosted(job: Job, posted: FilterState['posted'], nowMs: number): boolean {
  if (!posted) return true
  const cutoff = nowMs - postedDays(posted) * 24 * 3600 * 1000
  const jobTime = new Date(job.posted_at || job.first_seen).getTime()
  return jobTime >= cutoff
}

function matchesExcept(
  job: Job,
  filters: FilterState,
  excludeGroup: FilterGroup | null,
  nowMs: number
): boolean {
  if (!matchesSearch(job, filters.q)) return false

  if (excludeGroup !== 'country' && !matchesCountry(job, filters.country, filters.includeRemote)) {
    return false
  }

  if (
    excludeGroup !== 'workMode' &&
    filters.workMode.length > 0 &&
    !filters.workMode.includes(job.work_mode)
  ) {
    return false
  }

  if (
    excludeGroup !== 'category' &&
    filters.category.length > 0 &&
    !filters.category.includes(job.category)
  ) {
    return false
  }

  if (
    excludeGroup !== 'level' &&
    filters.level.length > 0 &&
    !filters.level.includes(job.level)
  ) {
    return false
  }

  if (excludeGroup !== 'salaryOnly' && filters.salaryOnly && !job.salary_min && !job.salary_text) {
    return false
  }

  if (excludeGroup !== 'posted' && !matchesPosted(job, filters.posted, nowMs)) {
    return false
  }

  return true
}

/**
 * Filter jobs according to active search, country, category, level, workMode, posted, and salaryOnly filters.
 */
export function filterJobs(jobs: Job[], filters: FilterState, nowMs: number = Date.now()): Job[] {
  return jobs.filter((job) => matchesExcept(job, filters, null, nowMs))
}

export interface FacetedCounts {
  sidebar: Record<string, number>
  countryCounts: Record<string, number>
  countryTotal: number
}

/**
 * Compute faceted counts over deduped jobs:
 * Every filter option reflects the search query and all OTHER active filters,
 * excluding its own group's selection so users can see sibling counts.
 */
export function computeFacetedCounts(
  jobs: Job[],
  filters: FilterState,
  nowMs: number = Date.now()
): FacetedCounts {
  const deduped = dedupeJobs(jobs)
  const sidebar: Record<string, number> = {
    total: 0,
    remote_open: 0,
    salary_disclosed: 0,
    posted_1d: 0,
    posted_3d: 0,
    posted_7d: 0,
    posted_30d: 0,
    posted_: 0,
  }
  for (const mode of ALL_WORK_MODES) sidebar[`mode_${mode}`] = 0
  for (const cat of ALL_CATEGORIES) sidebar[`cat_${cat}`] = 0
  for (const lvl of ALL_LEVELS) sidebar[`lvl_${lvl}`] = 0

  const countryCounts: Record<string, number> = {}
  let countryTotal = 0

  const hasSpecificCountry = Boolean(filters.country && filters.country !== 'Anywhere')

  for (const job of deduped) {
    // Work Mode (exclude workMode selection)
    if (matchesExcept(job, filters, 'workMode', nowMs)) {
      const key = `mode_${job.work_mode}`
      sidebar[key] = (sidebar[key] || 0) + 1

      if (hasSpecificCountry) {
        if (job.work_mode === 'Remote' && (job.worldwide || job.probably_worldwide)) {
          sidebar.remote_open += 1
        }
      } else if (job.work_mode === 'Remote') {
        sidebar.remote_open += 1
      }
    }

    // Category (exclude category selection)
    if (matchesExcept(job, filters, 'category', nowMs)) {
      const key = `cat_${job.category}`
      sidebar[key] = (sidebar[key] || 0) + 1
    }

    // Level (exclude level selection)
    if (matchesExcept(job, filters, 'level', nowMs)) {
      const key = `lvl_${job.level}`
      sidebar[key] = (sidebar[key] || 0) + 1
    }

    // Posted (exclude posted selection)
    if (matchesExcept(job, filters, 'posted', nowMs)) {
      sidebar.posted_ += 1
      sidebar.total += 1
      if (matchesPosted(job, '1d', nowMs)) sidebar.posted_1d += 1
      if (matchesPosted(job, '3d', nowMs)) sidebar.posted_3d += 1
      if (matchesPosted(job, '7d', nowMs)) sidebar.posted_7d += 1
      if (matchesPosted(job, '30d', nowMs)) sidebar.posted_30d += 1
    }

    // Salary only (exclude salaryOnly selection)
    if (matchesExcept(job, filters, 'salaryOnly', nowMs)) {
      if (job.salary_min || job.salary_text) {
        sidebar.salary_disclosed += 1
      }
    }

    // Country dropdown (exclude country selection)
    if (matchesExcept(job, filters, 'country', nowMs)) {
      countryTotal += 1
      if (Array.isArray(job.countries)) {
        for (const c of job.countries) {
          countryCounts[c] = (countryCounts[c] || 0) + 1
        }
      }
    }
  }

  return { sidebar, countryCounts, countryTotal }
}

/**
 * Pure promotion partitioning logic:
 * - Promoted jobs must match all currently active filters.
 * - At most 3 pinned slots at top.
 * - If more than 3 match, choose randomly per page load (shuffle function can be injected).
 * - One slot per employer: a company can occupy only one pinned slot.
 * - Overflow promoted jobs stay in the normal list with their Featured label.
 * - Pinned jobs must not be duplicated in the normal list.
 */
export interface PromotionWindow {
  starts_at: string
  ends_at: string
}

function hashSeed(seed: number): number {
  const str = String(seed)
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Deterministic Fisher-Yates shuffle returning a new array without mutating input.
 * Works with both float seeds (e.g. Math.random()) and integer seeds.
 */
export function seededShuffle<T>(items: T[], seed: number): T[] {
  const result = [...items]
  const rng = mulberry32(hashSeed(seed))
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = result[i]
    result[i] = result[j]
    result[j] = tmp
  }
  return result
}

/**
 * Return true only when starts_at <= nowMs <= ends_at.
 */
export function isPromotionActive(
  promo: PromotionWindow | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!promo?.starts_at || !promo?.ends_at) return false
  const startMs = new Date(promo.starts_at).getTime()
  const endMs = new Date(promo.ends_at).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false
  return startMs <= nowMs && nowMs <= endMs
}

/**
 * Keep only promotions active at nowMs (starts_at <= nowMs <= ends_at).
 */
export function filterActivePromotions<T extends PromotionWindow>(
  promotions: T[] | null | undefined,
  nowMs: number = Date.now()
): T[] {
  if (!Array.isArray(promotions) || promotions.length === 0) return []
  return promotions.filter((p) => isPromotionActive(p, nowMs))
}

/**
 * Return a new job list where each job's promotions array contains only currently active rows.
 */
export function attachActivePromotionsOnly<T extends { promotions?: Job['promotions'] }>(
  jobs: T[],
  nowMs: number = Date.now()
): T[] {
  return jobs.map((job) => {
    const active = filterActivePromotions(job.promotions, nowMs)
    if (active.length === (job.promotions?.length || 0)) return job
    return { ...job, promotions: active }
  })
}

export function partitionPromotedJobs(
  matchingJobs: Job[],
  shuffleFn?: (items: Job[]) => Job[],
  nowMs: number = Date.now()
): PartitionedJobs {
  const promotedMatches: Job[] = []
  const organicJobs: Job[] = []

  for (const job of matchingJobs) {
    const activePromos = filterActivePromotions(job.promotions, nowMs)
    if (activePromos.length > 0) {
      promotedMatches.push(
        activePromos.length === (job.promotions?.length || 0)
          ? job
          : { ...job, promotions: activePromos }
      )
    } else {
      organicJobs.push(
        job.promotions && job.promotions.length > 0 ? { ...job, promotions: [] } : job
      )
    }
  }

  // Shuffle promoted candidates if shuffleFn provided or use as-is
  const orderedPromotions = shuffleFn ? shuffleFn([...promotedMatches]) : [...promotedMatches]

  const pinnedJobs: Job[] = []
  const overflowPromotedJobs: Job[] = []
  const seenCompanies = new Set<string>()

  for (const job of orderedPromotions) {
    const companyKey = (job.companies?.slug || job.company_id || job.companies?.name || job.id).toLowerCase()
    if (pinnedJobs.length < 3 && !seenCompanies.has(companyKey)) {
      pinnedJobs.push(job)
      seenCompanies.add(companyKey)
    } else {
      overflowPromotedJobs.push(job)
    }
  }

  // Regular list contains overflow promoted jobs + all organic jobs (pinned jobs are excluded)
  const regularJobs = [...overflowPromotedJobs, ...organicJobs]

  return {
    pinnedJobs,
    regularJobs,
  }
}
