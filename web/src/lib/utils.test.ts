import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sortMostRecentJobs,
  shouldLogApplyClick,
  analyzeApplyClickRequest,
  classifyUaFamily,
  hasSiteReferer,
  computeBoardStats,
  formatSalary,
  dedupeJobs,
} from './utils.ts'
import { fetchAllPages, warnIfPageLimitHit } from './supabase.ts'
import type { Job } from './types.ts'

function makeJob(id: string, companyId: string, timestamp: string): Job {
  return {
    id,
    source: 'greenhouse',
    company_id: companyId,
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
    posted_at: null,
    salary_min: null,
    salary_max: null,
    salary_currency: null,
    salary_text: null,
    status: 'active',
    first_seen: timestamp,
    last_seen: timestamp,
    companies: {
      id: companyId,
      slug: companyId,
      name: companyId.toUpperCase(),
      ats: 'greenhouse',
      domain: `${companyId}.com`,
      logo_url: null,
      hq_country: 'United States',
      blocked: false,
      created_at: '2026-11-01T00:00:00Z',
    },
    promotions: [],
  }
}

test('sortMostRecentJobs: 12 jobs (6 from A, 6 from 5 others) with same timestamp -> no company fills >2 of first 6 slots', () => {
  const ts = '2026-11-22T15:39:58Z'
  const jobs: Job[] = [
    makeJob('a1', 'comp-a', ts),
    makeJob('a2', 'comp-a', ts),
    makeJob('a3', 'comp-a', ts),
    makeJob('a4', 'comp-a', ts),
    makeJob('a5', 'comp-a', ts),
    makeJob('a6', 'comp-a', ts),
    makeJob('b1', 'comp-b', ts),
    makeJob('b2', 'comp-b', ts),
    makeJob('c1', 'comp-c', ts),
    makeJob('d1', 'comp-d', ts),
    makeJob('e1', 'comp-e', ts),
    makeJob('f1', 'comp-f', ts),
  ]

  for (const seed of [0.1, 0.42, 0.77, 0.99]) {
    const sorted = sortMostRecentJobs(jobs, seed)
    assert.equal(sorted.length, 12)

    const firstSix = sorted.slice(0, 6)
    const counts = new Map<string, number>()
    for (const j of firstSix) {
      counts.set(j.company_id, (counts.get(j.company_id) || 0) + 1)
    }

    for (const [comp, count] of counts.entries()) {
      assert.ok(
        count <= 2,
        `Company ${comp} filled ${count} of the first 6 slots (seed=${seed})`
      )
    }
  }
})

test('sortMostRecentJobs: 5-minute tie window groups nearby timestamps and respects seed stability', () => {
  const jobs: Job[] = [
    makeJob('a1', 'comp-a', '2026-11-22T15:39:58Z'),
    makeJob('a2', 'comp-a', '2026-11-22T15:39:58Z'),
    makeJob('a3', 'comp-a', '2026-11-22T15:39:58Z'),
    makeJob('b1', 'comp-b', '2026-11-22T15:37:00Z'), // within 5 min of 15:39:58
    makeJob('c1', 'comp-c', '2026-11-22T15:36:00Z'), // within 5 min of 15:39:58
    makeJob('old', 'comp-d', '2026-11-22T15:00:00Z'), // outside 5 min window -> must come last
  ]

  const run1 = sortMostRecentJobs(jobs, 0.12345)
  const run2 = sortMostRecentJobs(jobs, 0.12345)

  assert.deepEqual(
    run1.map((j) => j.id),
    run2.map((j) => j.id),
    'Order must be stable for the same seed'
  )
  assert.equal(run1[run1.length - 1].id, 'old', 'Job outside 5-minute window must sort after newer bucket')
  assert.ok(run1.slice(0, 3).some((j) => j.company_id !== 'comp-a'), 'Round-robin mixes companies within 5-min bucket')
})

test('shouldLogApplyClick: logs normal Chrome UA, skips Googlebot, missing UA, and prefetch', () => {
  const chromeHeaders = new Headers({
    'user-agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  })
  assert.equal(shouldLogApplyClick(chromeHeaders), true)

  const googlebotHeaders = new Headers({
    'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  })
  assert.equal(shouldLogApplyClick(googlebotHeaders), false)

  const missingUaHeaders = new Headers()
  assert.equal(shouldLogApplyClick(missingUaHeaders), false)

  const prefetchHeaders = new Headers({
    'user-agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'sec-purpose': 'prefetch',
  })
  assert.equal(shouldLogApplyClick(prefetchHeaders), false)

  const purposePrefetchHeaders = new Headers({
    'user-agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    purpose: 'prefetch',
  })
  assert.equal(shouldLogApplyClick(purposePrefetchHeaders), false)
})

test('computeBoardStats: returns deduped active job count, distinct companies, and country counts', () => {
  const ts = '2026-11-22T15:39:58Z'
  const jobs: Job[] = [
    makeJob('1', 'comp-a', ts),
    { ...makeJob('2', 'comp-a', ts), id: '2', title: 'Role 1', location: 'Remote' }, // duplicate of '1' (same company + title + location)
    { ...makeJob('3', 'comp-b', ts), countries: ['Canada'] },
  ]
  // Align job '1' title with '2' so they collapse
  jobs[0].title = 'Role 1'

  const stats = computeBoardStats(jobs)
  assert.equal(stats.total, 2, 'Total must equal deduped card count (2), not raw row count (3)')
  assert.equal(stats.companyCount, 2, 'Distinct company count must be 2')
  assert.deepEqual(stats.countryCounts, { 'United States': 1, Canada: 1 })
})

test('formatSalary: formats INR in Lakhs/Crores with rupee symbol instead of USD dollar sign', () => {
  assert.equal(formatSalary(2500000, 5000000, 'INR', null), '₹25L – ₹50L')
  assert.equal(formatSalary(1250000, 1800000, 'INR', null), '₹12.5L – ₹18L')
  assert.equal(formatSalary(10000000, 15000000, 'INR', null), '₹1Cr – ₹1.5Cr')
  assert.equal(formatSalary(120000, 160000, 'USD', null), '$120k – 160k')
  assert.equal(formatSalary(null, null, null, null), null)
})

test('dedupeJobs: collapses Indian city aliases (Bangalore/Bengaluru, Gurgaon/Gurugram) for same company and title', () => {
  const ts = '2026-11-22T15:39:58Z'
  const jobs: Job[] = [
    { ...makeJob('1', 'comp-a', ts), title: 'Security Engineer', location: 'Bangalore, India' },
    { ...makeJob('2', 'comp-a', ts), title: 'Security Engineer', location: 'Bengaluru, India' },
    { ...makeJob('3', 'comp-b', ts), title: 'SOC Analyst', location: 'Gurgaon, India' },
    { ...makeJob('4', 'comp-b', ts), title: 'SOC Analyst', location: 'Gurugram, India' },
  ]
  const deduped = dedupeJobs(jobs)
  assert.equal(deduped.length, 2)
})

test('dedupeJobs: preserves promotions on duplicate rows without reordering', () => {
  const ts = '2026-11-22T15:39:58Z'
  const promoA = [
    {
      id: 'p1',
      company_id: 'comp-a',
      job_id: '2',
      tier: 'featured' as const,
      highlight: false,
      starts_at: ts,
      ends_at: ts,
      price_cents: 19900,
      currency: 'USD',
      notes: null,
      contact_email: null,
      report_token: 'tok-1',
    },
  ]
  const promoB = [{ ...promoA[0], id: 'p2', job_id: '1' }]

  // (a) duplicates with no promotions keep first row, same order, same length
  const noPromo = dedupeJobs([
    { ...makeJob('1', 'comp-a', ts), title: 'Sec Eng', location: 'Remote' },
    { ...makeJob('2', 'comp-b', ts), title: 'SOC Analyst', location: 'Remote' },
    { ...makeJob('3', 'comp-a', ts), title: 'Sec Eng', location: 'Remote' },
  ])
  assert.deepEqual(noPromo.map((j) => j.id), ['1', '2'])

  // (b) promoted duplicate later replaces earlier unpromoted one in place (at index 0)
  const laterPromoted = dedupeJobs([
    { ...makeJob('1', 'comp-a', ts), title: 'Sec Eng', location: 'Remote', promotions: [] },
    { ...makeJob('2', 'comp-b', ts), title: 'SOC Analyst', location: 'Remote' },
    { ...makeJob('3', 'comp-a', ts), title: 'Sec Eng', location: 'Remote', promotions: promoA },
  ])
  assert.deepEqual(laterPromoted.map((j) => j.id), ['3', '2'])
  assert.equal(laterPromoted[0].promotions?.length, 1)

  // (c) if both are promoted, the first is kept
  const bothPromoted = dedupeJobs([
    { ...makeJob('1', 'comp-a', ts), title: 'Sec Eng', location: 'Remote', promotions: promoB },
    { ...makeJob('2', 'comp-a', ts), title: 'Sec Eng', location: 'Remote', promotions: promoA },
  ])
  assert.deepEqual(bothPromoted.map((j) => j.id), ['1'])
  assert.equal(bothPromoted[0].promotions?.[0].id, 'p2')

  // (d) different keys are untouched
  const distinct = dedupeJobs([
    { ...makeJob('1', 'comp-a', ts), title: 'Sec Eng', location: 'Austin, TX' },
    { ...makeJob('2', 'comp-a', ts), title: 'Sec Eng', location: 'New York, NY' },
    { ...makeJob('3', 'comp-b', ts), title: 'Sec Eng', location: 'Austin, TX' },
  ])
  assert.deepEqual(distinct.map((j) => j.id), ['1', '2', '3'])
})

test('fetchAllPages: paginates across multiple chunks until fewer than chunkSize rows return', async () => {
  const totalRows = 2500
  const calls: Array<[number, number]> = []
  const rows = await fetchAllPages<number>(async (from, to) => {
    calls.push([from, to])
    const slice: number[] = []
    for (let i = from; i <= Math.min(to, totalRows - 1); i++) {
      slice.push(i)
    }
    return { data: slice, error: null }
  }, 1000)

  assert.equal(rows.length, 2500)
  assert.deepEqual(calls, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ])
})

test('warnIfPageLimitHit: warns when an unpaginated query returns exactly 1,000 rows', () => {
  const warnings: string[] = []
  const origWarn = console.warn
  console.warn = (...args: unknown[]) => warnings.push(args.join(' '))
  try {
    assert.equal(warnIfPageLimitHit(999, 'testQuery'), false)
    assert.equal(warnIfPageLimitHit(1000, 'testQuery'), true)
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /testQuery/)
    assert.match(warnings[0], /1000/)
  } finally {
    console.warn = origWarn
  }
})

test('analyzeApplyClickRequest: normal click with referer logs, HEAD/prefetch/no-referer-cors skip, empty UA classified as bot', () => {
  const chromeUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  // Normal click with secruit.co referer
  const normal = analyzeApplyClickRequest(
    'GET',
    new Headers({
      'user-agent': chromeUa,
      referer: 'https://secruit.co/companies/cloudflare',
      'sec-fetch-user': '?1',
      'sec-fetch-site': 'same-origin',
      'sec-fetch-mode': 'navigate',
    })
  )
  assert.equal(normal.skip, false)
  assert.equal(normal.has_site_referer, true)
  assert.equal(normal.sec_fetch_user, true)
  assert.equal(normal.sec_fetch_site, 'same-origin')
  assert.equal(normal.ua_family, 'chrome')
  assert.equal(normal.user_agent, chromeUa)

  // HEAD request does not log
  const head = analyzeApplyClickRequest(
    'HEAD',
    new Headers({ 'user-agent': chromeUa, referer: 'https://secruit.co/' })
  )
  assert.equal(head.skip, true)

  // Prefetch / prerender / next-router-prefetch headers do not log
  assert.equal(
    analyzeApplyClickRequest('GET', new Headers({ 'user-agent': chromeUa, 'sec-purpose': 'prefetch' })).skip,
    true
  )
  assert.equal(
    analyzeApplyClickRequest('GET', new Headers({ 'user-agent': chromeUa, purpose: 'prerender' })).skip,
    true
  )
  assert.equal(
    analyzeApplyClickRequest('GET', new Headers({ 'user-agent': chromeUa, 'next-router-prefetch': '1' })).skip,
    true
  )

  // no-cors or cors with no referer does not log
  assert.equal(
    analyzeApplyClickRequest('GET', new Headers({ 'user-agent': chromeUa, 'sec-fetch-mode': 'no-cors' })).skip,
    true
  )
  assert.equal(
    analyzeApplyClickRequest('GET', new Headers({ 'user-agent': chromeUa, 'sec-fetch-mode': 'cors' })).skip,
    true
  )

  // Empty UA on normal GET still logs, with ua_family = 'bot'
  const emptyUa = analyzeApplyClickRequest('GET', new Headers())
  assert.equal(emptyUa.skip, false)
  assert.equal(emptyUa.ua_family, 'bot')
  assert.equal(emptyUa.user_agent, null)

  // user_agent truncated to 200 characters
  const longUa = 'Mozilla/5.0 ' + 'x'.repeat(250)
  assert.equal(
    analyzeApplyClickRequest('GET', new Headers({ 'user-agent': longUa })).user_agent?.length,
    200
  )

  // Referer host helper checks allowed hosts including Vercel env host
  assert.equal(hasSiteReferer('https://www.secruit.co/'), true)
  assert.equal(hasSiteReferer('https://example.com/'), false)
  assert.equal(hasSiteReferer('https://preview-123.vercel.app/jobs', ['preview-123.vercel.app']), true)

  // UA family classification
  assert.equal(classifyUaFamily('Mozilla/5.0 Chrome/131.0 Safari/537.36 Edg/131.0'), 'edge')
  assert.equal(classifyUaFamily('Mozilla/5.0 Version/17.0 Safari/605.1.15'), 'safari')
  assert.equal(classifyUaFamily('Mozilla/5.0 Firefox/132.0'), 'firefox')
  assert.equal(classifyUaFamily('axios/1.7.0'), 'bot')
  assert.equal(classifyUaFamily('curl/8.7.1'), 'bot')
})
