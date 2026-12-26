import test from 'node:test'
import assert from 'node:assert/strict'
import {
  partitionPromotedJobs,
  filterJobs,
  computeFacetedCounts,
  isPromotionActive,
  filterActivePromotions,
  attachActivePromotionsOnly,
  seededShuffle,
} from './promotions.ts'
import type { Job, FilterState } from './types.ts'

function makeJob(id: string, companySlug: string, isPromoted = false, overrides: Partial<Job> = {}): Job {
  return {
    id,
    source: 'greenhouse',
    company_id: companySlug,
    external_id: id,
    title: `Role ${id}`,
    location: 'Remote',
    countries: ['United States'],
    work_mode: 'Remote',
    worldwide: false,
    probably_worldwide: false,
    department: 'Security',
    category: 'Security Engineering',
    level: 'Senior',
    apply_url: `https://example.com/apply/${id}`,
    posted_at: new Date().toISOString(),
    salary_min: 150000,
    salary_max: 180000,
    salary_currency: 'USD',
    salary_text: '$150k - $180k',
    status: 'active',
    first_seen: new Date().toISOString(),
    last_seen: new Date().toISOString(),
    companies: {
      id: companySlug,
      slug: companySlug,
      name: companySlug.toUpperCase(),
      ats: 'greenhouse',
      domain: `${companySlug}.com`,
      logo_url: null,
      hq_country: 'United States',
      blocked: false,
      created_at: new Date().toISOString(),
    },
    promotions: isPromoted
      ? [
          {
            id: `promo-${id}`,
            company_id: companySlug,
            job_id: id,
            tier: 'featured',
            highlight: false,
            starts_at: new Date().toISOString(),
            ends_at: new Date(Date.now() + 86400000).toISOString(),
            price_cents: 19900,
            currency: 'USD',
            notes: null,
            contact_email: null,
            report_token: null,
          },
        ]
      : [],
    ...overrides,
  }
}

test('partitionPromotedJobs: enforces max 3 pinned jobs at top', () => {
  const jobs: Job[] = [
    makeJob('1', 'comp-a', true),
    makeJob('2', 'comp-b', true),
    makeJob('3', 'comp-c', true),
    makeJob('4', 'comp-d', true),
    makeJob('5', 'comp-e', true),
    makeJob('6', 'comp-f', false),
  ]

  const { pinnedJobs, regularJobs } = partitionPromotedJobs(jobs)

  assert.equal(pinnedJobs.length, 3, 'Must pin at most 3 jobs')
  assert.equal(regularJobs.length, 3, '2 overflow promoted + 1 organic job')
})

test('partitionPromotedJobs: enforces one slot per employer', () => {
  const jobs: Job[] = [
    makeJob('1', 'comp-a', true),
    makeJob('2', 'comp-a', true), // Same company comp-a
    makeJob('3', 'comp-b', true),
    makeJob('4', 'comp-c', false),
  ]

  const { pinnedJobs, regularJobs } = partitionPromotedJobs(jobs)

  assert.equal(pinnedJobs.length, 2, 'Only 1 slot per company (comp-a and comp-b)')
  assert.deepEqual(
    pinnedJobs.map((j) => j.company_id),
    ['comp-a', 'comp-b']
  )

  // Second comp-a job must be in regularJobs
  const overflowCompA = regularJobs.find((j) => j.id === '2')
  assert.ok(overflowCompA, 'Second promoted job from comp-a must overflow into regularJobs')
})

test('partitionPromotedJobs: overflow promoted jobs remain in list with promotion metadata', () => {
  const jobs: Job[] = [
    makeJob('1', 'comp-a', true),
    makeJob('2', 'comp-b', true),
    makeJob('3', 'comp-c', true),
    makeJob('4', 'comp-d', true), // 4th promoted job -> overflow
    makeJob('5', 'comp-e', false),
  ]

  const { pinnedJobs, regularJobs } = partitionPromotedJobs(jobs)

  assert.equal(pinnedJobs.length, 3)
  const overflowJob = regularJobs.find((j) => j.id === '4')
  assert.ok(overflowJob, 'Overflow promoted job must be in regularJobs')
  assert.equal(overflowJob?.promotions?.length, 1, 'Overflow job retains its promotion object')

  // Check pinned jobs are NOT duplicated in regularJobs
  for (const pinned of pinnedJobs) {
    const duplicate = regularJobs.find((j) => j.id === pinned.id)
    assert.equal(duplicate, undefined, `Pinned job ${pinned.id} must not be duplicated in regularJobs`)
  }
})

test('filterJobs: filter mismatch is excluded so it is never pinned', () => {
  const defaultFilters: FilterState = {
    q: 'Cloud',
    country: 'United States',
    includeRemote: true,
    category: ['Cloud Security'],
    level: [],
    workMode: [],
    posted: '',
    salaryOnly: false,
    sort: 'newest',
    page: 1,
  }

  const promotedMismatch = makeJob('1', 'comp-a', true, {
    category: 'SOC & Incident Response', // Mismatch!
    title: 'SOC Analyst',
  })
  const promotedMatch = makeJob('2', 'comp-b', true, {
    category: 'Cloud Security', // Matches!
    title: 'Senior Cloud Security Architect',
  })

  const filtered = filterJobs([promotedMismatch, promotedMatch], defaultFilters)
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].id, '2')

  const { pinnedJobs } = partitionPromotedJobs(filtered)
  assert.equal(pinnedJobs.length, 1)
  assert.equal(pinnedJobs[0].id, '2', 'Only matching promoted job is pinned')
})

test('computeFacetedCounts: excludes own group selection, dedupes, and respects search + other filters', () => {
  const now = Date.UTC(2026, 11, 23, 12, 0, 0)
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString()

  const jobs: Job[] = [
    makeJob('1', 'comp-a', false, {
      title: 'Cloud Security Engineer',
      work_mode: 'Remote',
      category: 'Cloud Security',
      level: 'Senior',
      countries: ['India'],
      location: 'Bengaluru, India',
      posted_at: hoursAgo(12),
      salary_min: 3000000,
    }),
    // Duplicate of job 1 via Bangalore/Bengaluru alias — must collapse in counts
    makeJob('1-dup', 'comp-a', false, {
      title: 'Cloud Security Engineer',
      work_mode: 'Remote',
      category: 'Cloud Security',
      level: 'Senior',
      countries: ['India'],
      location: 'Bangalore, India',
      posted_at: hoursAgo(12),
      salary_min: 3000000,
    }),
    makeJob('2', 'comp-b', false, {
      title: 'Cloud Security Engineer',
      work_mode: 'Hybrid',
      category: 'Cloud Security',
      level: 'Mid-level',
      countries: ['India'],
      location: 'Pune, India',
      posted_at: hoursAgo(48),
      salary_min: null,
      salary_text: null,
    }),
    makeJob('3', 'comp-c', false, {
      title: 'SOC Analyst',
      work_mode: 'On-site',
      category: 'SOC & Incident Response',
      level: 'Entry / Intern',
      countries: ['United States'],
      location: 'Austin, TX',
      posted_at: hoursAgo(200),
      salary_min: 90000,
    }),
  ]

  // With Remote selected, sibling Work Mode count for Hybrid must still show 1
  const remoteFilters: FilterState = {
    q: '',
    country: 'India',
    includeRemote: true,
    category: ['Cloud Security'],
    level: [],
    workMode: ['Remote'],
    posted: '',
    salaryOnly: false,
    sort: 'newest',
    page: 1,
  }

  const faceted = computeFacetedCounts(jobs, remoteFilters, now)
  assert.equal(faceted.sidebar['mode_Remote'], 1, 'Duplicate job 1-dup must be collapsed')
  assert.equal(faceted.sidebar['mode_Hybrid'], 1, 'Sibling Hybrid count stays visible while Remote is selected')
  assert.equal(faceted.sidebar['mode_On-site'], 0)
  assert.equal(faceted.sidebar['cat_Cloud Security'], 1, 'Category count respects active workMode=Remote')
  assert.equal(faceted.sidebar['cat_SOC & Incident Response'], 0)
  assert.equal(faceted.sidebar['salary_disclosed'], 1)
  assert.equal(faceted.sidebar['posted_1d'], 1)
  assert.equal(faceted.sidebar['posted_3d'], 1)
  assert.equal(faceted.sidebar['posted_'], 1)
  assert.equal(faceted.countryCounts['India'], 1)
  assert.equal(faceted.countryCounts['United States'] ?? 0, 0)

  // Zero-result combination: search term matches nothing
  const zeroFilters: FilterState = {
    ...remoteFilters,
    q: 'nonexistent-xyz-role',
  }
  const zeroFaceted = computeFacetedCounts(jobs, zeroFilters, now)
  assert.equal(filterJobs(jobs, zeroFilters, now).length, 0)
  assert.equal(zeroFaceted.sidebar['mode_Remote'], 0)
  assert.equal(zeroFaceted.sidebar['mode_Hybrid'], 0)
  assert.equal(zeroFaceted.sidebar['remote_open'], 0)
  assert.equal(zeroFaceted.sidebar['salary_disclosed'], 0)
  assert.equal(zeroFaceted.sidebar['posted_'], 0)
  assert.equal(zeroFaceted.countryTotal, 0)
})

test('promotion active window helpers: keep only starts_at <= now <= ends_at', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0)
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString()
  const hour = 3600 * 1000

  const basePromo = {
    company_id: 'comp-a',
    job_id: 'j1',
    price_cents: 19900,
    currency: 'USD',
    notes: null,
    contact_email: null,
    report_token: 'tok',
  }
  const active = {
    ...basePromo,
    id: 'p-active',
    tier: 'featured' as const,
    highlight: false,
    starts_at: iso(-2 * hour),
    ends_at: iso(2 * hour),
  }
  const expired = {
    ...basePromo,
    id: 'p-expired',
    tier: 'featured_plus' as const,
    highlight: true,
    starts_at: iso(-48 * hour),
    ends_at: iso(-1 * hour),
  }
  const scheduled = {
    ...basePromo,
    id: 'p-future',
    tier: 'featured' as const,
    highlight: false,
    starts_at: iso(1 * hour),
    ends_at: iso(48 * hour),
  }

  assert.equal(isPromotionActive(active, now), true)
  assert.equal(isPromotionActive(expired, now), false)
  assert.equal(isPromotionActive(scheduled, now), false)
  assert.deepEqual(
    filterActivePromotions([active, expired, scheduled], now).map((p) => p.id),
    ['p-active']
  )

  const jobWithExpired = { ...makeJob('e1', 'comp-a', false), promotions: [expired] }
  const jobWithActive = { ...makeJob('a1', 'comp-b', false), promotions: [active, scheduled] }

  const sanitized = attachActivePromotionsOnly([jobWithExpired, jobWithActive], now)
  assert.equal(sanitized[0].promotions?.length, 0)
  assert.deepEqual(sanitized[1].promotions?.map((p) => p.id), ['p-active'])

  // partitionPromotedJobs must also ignore expired/scheduled promotions even if cached
  const { pinnedJobs, regularJobs } = partitionPromotedJobs([jobWithExpired, jobWithActive], undefined, now)
  assert.deepEqual(pinnedJobs.map((j) => j.id), ['a1'])
  assert.deepEqual(regularJobs.map((j) => j.id), ['e1'])
  assert.equal(regularJobs[0].promotions?.length, 0)
})

test('seededShuffle: deterministic per seed, varies across seeds, does not mutate input, pins stable 3', () => {
  const input = ['a', 'b', 'c', 'd', 'e', 'f']
  const snapshot = [...input]

  const r1 = seededShuffle(input, 0.42)
  const r2 = seededShuffle(input, 0.42)
  assert.deepEqual(r1, r2, 'Same seed must produce identical order')
  assert.deepEqual(input, snapshot, 'Input array must not be mutated')
  assert.notEqual(r1, input, 'Must return a new array')

  const orders = new Set([0.11, 0.42, 0.73, 1, 2, 99].map((s) => seededShuffle(input, s).join(',')))
  assert.ok(orders.size > 1, 'Different seeds should produce different orders')

  const promotedJobs: Job[] = [
    makeJob('1', 'comp-a', true),
    makeJob('2', 'comp-b', true),
    makeJob('3', 'comp-c', true),
    makeJob('4', 'comp-d', true),
    makeJob('5', 'comp-e', true),
  ]
  const p1 = partitionPromotedJobs(promotedJobs, (items) => seededShuffle(items, 0.42))
  const p2 = partitionPromotedJobs(promotedJobs, (items) => seededShuffle(items, 0.42))
  assert.equal(p1.pinnedJobs.length, 3)
  assert.deepEqual(
    p1.pinnedJobs.map((j) => j.id),
    p2.pinnedJobs.map((j) => j.id),
    'Same seed must always pin the same 3 promoted jobs'
  )
})
