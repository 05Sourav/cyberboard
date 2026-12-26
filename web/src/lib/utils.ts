import type { FilterState, Job } from './types.ts'
import { LAUNCH_DATE } from '../config/site.ts'

/** Parse URL search params into a FilterState object. */
export function parseFilters(params: URLSearchParams): FilterState {
  return {
    q: params.get('q') || '',
    country: params.get('country') || 'Anywhere',
    includeRemote: params.get('remote') !== 'false',
    category: (params.getAll('category') as FilterState['category']),
    level: (params.getAll('level') as FilterState['level']),
    workMode: (params.getAll('mode') as FilterState['workMode']),
    posted: (params.get('posted') || '') as FilterState['posted'],
    salaryOnly: params.get('salary') === '1',
    sort: (params.get('sort') as FilterState['sort']) || 'newest',
    page: parseInt(params.get('page') || '1', 10),
  }
}

/** Serialize a FilterState back to a URLSearchParams string. */
export function serializeFilters(filters: Partial<FilterState>): string {
  const p = new URLSearchParams()
  if (filters.q) p.set('q', filters.q)
  if (filters.country && filters.country !== 'Anywhere') p.set('country', filters.country)
  if (filters.includeRemote === false) p.set('remote', 'false')
  filters.category?.forEach(c => p.append('category', c))
  filters.level?.forEach(l => p.append('level', l))
  filters.workMode?.forEach(m => p.append('mode', m))
  if (filters.posted) p.set('posted', filters.posted)
  if (filters.salaryOnly) p.set('salary', '1')
  if (filters.sort && filters.sort !== 'newest') p.set('sort', filters.sort)
  if (filters.page && filters.page > 1) p.set('page', String(filters.page))
  return p.toString()
}

/** Format a relative timestamp from an ISO date string. */
export function timeAgo(isoDate: string | null): string {
  if (!isoDate) return ''
  const ms = Date.now() - new Date(isoDate).getTime()
  const minutes = Math.floor(ms / 60000)
  if (minutes < 60) return minutes <= 1 ? 'Just now' : `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return '1 day ago'
  if (days < 7) return `${days} days ago`
  if (days < 30) return `${Math.floor(days / 7)}w ago`
  return `${Math.floor(days / 30)}mo ago`
}

/** Format salary range into a compact chip label. */
export function formatSalary(
  min: number | null,
  max: number | null,
  currency: string | null,
  text: string | null,
): string | null {
  if (text) return text
  if (!min && !max) return null

  const curr = (currency || 'USD').toUpperCase()
  if (curr === 'INR') {
    const fmtInr = (n: number) => {
      if (n >= 10_000_000) {
        const cr = n / 10_000_000
        return `${Number.isInteger(cr) ? cr : cr.toFixed(1)}Cr`
      }
      if (n >= 100_000) {
        const lakh = n / 100_000
        return `${Number.isInteger(lakh) ? lakh : lakh.toFixed(1)}L`
      }
      if (n >= 1000) return `${Math.round(n / 1000)}k`
      return String(n)
    }
    if (min && max) return `₹${fmtInr(min)} – ₹${fmtInr(max)}`
    if (min) return `₹${fmtInr(min)}+`
    return null
  }

  const fmt = (n: number) => {
    if (n >= 1000) return `${Math.round(n / 1000)}k`
    return String(n)
  }
  const symbolMap: Record<string, string> = {
    GBP: '£',
    EUR: '€',
    CAD: 'CA$',
    AUD: 'A$',
    SGD: 'S$',
    JPY: '¥',
    CHF: 'CHF ',
    USD: '$',
  }
  const symbol = symbolMap[curr] ?? `${curr} `
  if (min && max) return `${symbol}${fmt(min)} – ${fmt(max)}`
  if (min) return `${symbol}${fmt(min)}+`
  return null
}

/** Get company initials for letter logo placeholder. */
export function companyInitials(name: string): string {
  const words = name.trim().split(/\s+/)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

/**
 * Check if a job qualifies for the "NEW" badge:
 * - first_seen must be after LAUNCH_DATE (seeded/initial jobs never show NEW)
 * - must be within 3 days (72 hours) of current time
 * - never for jobs from a company's first-ever fetch (identified when job.first_seen
 *   is within 2 hours of company.created_at)
 */
export function isNew(
  firstSeen: string,
  launchDate: string = LAUNCH_DATE,
  companyCreatedAt?: string | null
): boolean {
  if (!firstSeen) return false
  const seen = new Date(firstSeen).getTime()
  const launch = new Date(launchDate).getTime()
  if (seen <= launch) return false // Seeded jobs are never NEW

  // Exclude jobs from a company's first-ever fetch
  if (companyCreatedAt) {
    const compCreated = new Date(companyCreatedAt).getTime()
    if (Math.abs(seen - compCreated) < 2 * 60 * 60 * 1000) {
      return false
    }
  }

  return Date.now() - seen < 3 * 24 * 60 * 60 * 1000
}

/**
 * Interleave jobs so at most `maxConsecutive` cards from the same company appear consecutively.
 * Preserves the original sort order as closely as possible.
 */
export function interleaveCompanyJobs(jobs: Job[], maxConsecutive = 2): Job[] {
  if (jobs.length <= maxConsecutive) return jobs

  const result: Job[] = []
  const remaining = [...jobs]

  while (remaining.length > 0) {
    const last1 = result.length > 0 ? (result[result.length - 1].companies?.id || result[result.length - 1].company_id) : null
    const last2 = result.length > 1 ? (result[result.length - 2].companies?.id || result[result.length - 2].company_id) : null

    const disallowCompany = (last1 && last2 && last1 === last2) ? last1 : null

    let pickIndex = -1
    if (disallowCompany) {
      pickIndex = remaining.findIndex((j) => (j.companies?.id || j.company_id) !== disallowCompany)
    }

    if (pickIndex === -1) {
      pickIndex = 0
    }

    result.push(remaining.splice(pickIndex, 1)[0])
  }

  return result
}

const TIE_BUCKET_WINDOW_MS = 5 * 60 * 1000

function hashCompanyRank(companyKey: string, seed: number): number {
  const str = `${seed}:${companyKey}`
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

/**
 * Sort jobs by "Most recent" (posted_at if known, otherwise first_seen) descending.
 * Jobs with sort keys within 5 minutes are grouped into tie buckets and ordered
 * round-robin across companies (in a random-but-stable order per page seed),
 * followed by max-2-consecutive company interleaving.
 */
export function sortMostRecentJobs(jobs: Job[], seed = 0): Job[] {
  if (jobs.length <= 1) return [...jobs]

  const withTimes = jobs.map((job) => ({
    job,
    time: new Date(job.posted_at || job.first_seen).getTime(),
  }))

  withTimes.sort((a, b) => b.time - a.time)

  // Group into 5-minute tie buckets
  const buckets: Array<Array<{ job: Job; time: number }>> = []
  let currentBucket: Array<{ job: Job; time: number }> = []
  let bucketAnchor = withTimes[0].time

  for (const item of withTimes) {
    if (currentBucket.length === 0 || bucketAnchor - item.time <= TIE_BUCKET_WINDOW_MS) {
      currentBucket.push(item)
    } else {
      buckets.push(currentBucket)
      currentBucket = [item]
      bucketAnchor = item.time
    }
  }
  if (currentBucket.length > 0) {
    buckets.push(currentBucket)
  }

  // Round-robin across companies within each tie bucket
  const ordered: Job[] = []
  for (const bucket of buckets) {
    const byCompany = new Map<string, Job[]>()
    for (const { job } of bucket) {
      const key = job.companies?.id || job.company_id || job.companies?.slug || job.companies?.name || job.id
      const list = byCompany.get(key)
      if (list) {
        list.push(job)
      } else {
        byCompany.set(key, [job])
      }
    }

    const companyGroups = Array.from(byCompany.entries())
      .sort(([keyA], [keyB]) => hashCompanyRank(keyA, seed) - hashCompanyRank(keyB, seed))
      .map(([, list]) => list)

    const bucketOrdered: Job[] = []
    const maxLen = Math.max(...companyGroups.map((g) => g.length))
    for (let round = 0; round < maxLen; round++) {
      for (const group of companyGroups) {
        if (round < group.length) {
          bucketOrdered.push(group[round])
        }
      }
    }

    ordered.push(...interleaveCompanyJobs(bucketOrdered, 2))
  }

  return ordered
}

/** Detect country from browser timezone (Intl). */
export function countryFromTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const tzCountryMap: Record<string, string> = {
      'Asia/Calcutta': 'India',
      'Asia/Kolkata': 'India',
      'America/New_York': 'United States',
      'America/Chicago': 'United States',
      'America/Denver': 'United States',
      'America/Los_Angeles': 'United States',
      'America/Toronto': 'Canada',
      'America/Vancouver': 'Canada',
      'Europe/London': 'United Kingdom',
      'Europe/Dublin': 'Ireland',
      'Europe/Berlin': 'Germany',
      'Europe/Paris': 'France',
      'Europe/Amsterdam': 'Netherlands',
      'Europe/Madrid': 'Spain',
      'Europe/Warsaw': 'Poland',
      'Asia/Jerusalem': 'Israel',
      'Asia/Tel_Aviv': 'Israel',
      'Asia/Singapore': 'Singapore',
      'Australia/Sydney': 'Australia',
      'Australia/Melbourne': 'Australia',
      'Asia/Tokyo': 'Japan',
      'America/Sao_Paulo': 'Brazil',
    }
    return tzCountryMap[tz] || null
  } catch {
    return null
  }
}

/** Normalize Indian city name variants so dedupe treats Bangalore/Bengaluru etc. identically. */
export function normalizeLocationForDedupe(location: string | null | undefined): string {
  return (location || '')
    .toLowerCase()
    .trim()
    .replace(/\bbangalore\b/g, 'bengaluru')
    .replace(/\bgurgaon\b/g, 'gurugram')
    .replace(/\bbombay\b/g, 'mumbai')
    .replace(/\bmadras\b/g, 'chennai')
    .replace(/\bcalcutta\b/g, 'kolkata')
    .replace(/\bnew delhi\b/g, 'delhi')
}

/** Collapse duplicate job listings sharing company, title, and location into a single card. */
export function dedupeJobs<
  T extends {
    title: string
    location?: string | null
    companies?: { name?: string; slug?: string } | null
    company_id?: string
    company?: string
  }
>(jobs: T[]): T[] {
  const seenIndex = new Map<string, number>()
  const result: T[] = []

  for (const job of jobs) {
    const comp = (job.company || job.company_id || job.companies?.slug || job.companies?.name || '').toLowerCase().trim()
    const title = (job.title || '').toLowerCase().trim()
    const loc = normalizeLocationForDedupe(job.location)
    const key = `${comp}|${title}|${loc}`

    const existingIdx = seenIndex.get(key)
    if (existingIdx === undefined) {
      seenIndex.set(key, result.length)
      result.push(job)
    } else {
      const existingPromos = (result[existingIdx] as { promotions?: unknown[] }).promotions?.length ?? 0
      const currentPromos = (job as { promotions?: unknown[] }).promotions?.length ?? 0
      if (existingPromos === 0 && currentPromos > 0) {
        result[existingIdx] = job
      }
    }
  }

  return result
}

const BOT_UA_RE =
  /bot|crawler|spider|slurp|preview|scan|monitor|headless|curl|wget|python|go-http|java|okhttp|axios|node-fetch|facebookexternalhit|whatsapp|telegram|slack|linkedin|twitter|discord|bingpreview|google-read-aloud|lighthouse/i

export type UaFamily = 'bot' | 'chrome' | 'safari' | 'firefox' | 'edge' | 'other'

/**
 * Classify a user-agent string into a coarse family.
 * Empty/missing UAs are treated as 'bot'.
 */
export function classifyUaFamily(uaHeader: string | null | undefined): UaFamily {
  const ua = (uaHeader || '').trim()
  if (!ua || BOT_UA_RE.test(ua)) {
    return 'bot'
  }
  if (/\bedg(?:e|a|ios)?\//i.test(ua)) return 'edge'
  if (/\b(?:chrome|crios)\//i.test(ua)) return 'chrome'
  if (/\b(?:firefox|fxios)\//i.test(ua)) return 'firefox'
  if (/\bsafari\//i.test(ua)) return 'safari'
  return 'other'
}

/**
 * Return true when the Referer header's hostname matches secruit.co, www.secruit.co,
 * or any configured deployment host passed via extraHosts.
 */
export function hasSiteReferer(
  referer: string | null | undefined,
  extraHosts: string[] = []
): boolean {
  if (!referer) return false
  try {
    const host = new URL(referer).hostname.toLowerCase()
    const allowed = new Set<string>(['secruit.co', 'www.secruit.co'])
    for (const h of extraHosts) {
      const trimmed = (h || '').trim().toLowerCase()
      if (!trimmed) continue
      try {
        const parsed = trimmed.includes('://') ? new URL(trimmed).hostname : trimmed.split('/')[0]
        if (parsed) allowed.add(parsed)
      } catch {
        // Ignore malformed host entry
      }
    }
    return allowed.has(host)
  } catch {
    return false
  }
}

export interface ApplyClickAnalysis {
  skip: boolean
  has_site_referer: boolean
  sec_fetch_user: boolean
  sec_fetch_site: string | null
  ua_family: UaFamily
  user_agent: string | null
}

/**
 * Inspect an incoming /go/[jobId] request to decide whether to skip logging
 * and extract diagnostic metadata for apply_click events.
 * Always keeps redirects unaffected.
 */
export function analyzeApplyClickRequest(
  method: string,
  headers: { get(name: string): string | null },
  extraHosts: string[] = []
): ApplyClickAnalysis {
  const referer = headers.get('referer')
  const secFetchUserHeader = headers.get('sec-fetch-user')
  const secFetchSiteHeader = headers.get('sec-fetch-site')
  const secFetchMode = (headers.get('sec-fetch-mode') || '').toLowerCase()
  const secPurpose = (headers.get('sec-purpose') || '').toLowerCase()
  const purpose = (headers.get('purpose') || '').toLowerCase()
  const nextRouterPrefetch = headers.get('next-router-prefetch')
  const rawUa = headers.get('user-agent')

  const isPrefetch =
    secPurpose.includes('prefetch') ||
    secPurpose.includes('prerender') ||
    purpose.includes('prefetch') ||
    purpose.includes('prerender') ||
    nextRouterPrefetch !== null

  const isNoRefererCors =
    (secFetchMode === 'no-cors' || secFetchMode === 'cors') && !referer

  const skip = method.toUpperCase() === 'HEAD' || isPrefetch || isNoRefererCors

  return {
    skip,
    has_site_referer: hasSiteReferer(referer, extraHosts),
    sec_fetch_user: secFetchUserHeader === '?1',
    sec_fetch_site: secFetchSiteHeader || null,
    ua_family: classifyUaFamily(rawUa),
    user_agent: rawUa ? rawUa.slice(0, 200) : null,
  }
}

/**
 * Determine whether an incoming /go/[jobId] request should be logged as an apply_click.
 * Skips missing/bot user-agents and prefetch requests while still allowing the redirect.
 */
export function shouldLogApplyClick(headers: { get(name: string): string | null }): boolean {
  const ua = (headers.get('user-agent') || '').trim()
  if (!ua || BOT_UA_RE.test(ua)) {
    return false
  }

  const secPurpose = (headers.get('sec-purpose') || '').toLowerCase()
  const purpose = (headers.get('purpose') || '').toLowerCase()
  if (secPurpose.includes('prefetch') || purpose.includes('prefetch')) {
    return false
  }

  return true
}

export interface BoardStats<T> {
  jobs: T[]
  total: number
  companyCount: number
  countryCounts: Record<string, number>
}

/**
 * Single shared definition of active board counts across Home, /api/jobs, and /employers:
 * dedupes active job listings and derives total roles, distinct companies, and country counts.
 */
export function computeBoardStats<
  T extends {
    title: string
    location?: string | null
    countries?: string[]
    companies?: { id?: string; name?: string; slug?: string } | null
    company_id?: string
    company?: string
  }
>(rawJobs: T[]): BoardStats<T> {
  const deduped = dedupeJobs(rawJobs)
  const companyIds = new Set<string>()
  const countryCounts: Record<string, number> = {}

  for (const job of deduped) {
    const cid = job.companies?.id || job.company_id
    if (cid) companyIds.add(cid)
    if (Array.isArray(job.countries)) {
      for (const c of job.countries) {
        countryCounts[c] = (countryCounts[c] || 0) + 1
      }
    }
  }

  return {
    jobs: deduped,
    total: deduped.length,
    companyCount: companyIds.size,
    countryCounts,
  }
}

