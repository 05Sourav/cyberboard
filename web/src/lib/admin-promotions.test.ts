import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseIstInputToIso,
  validateCreatePromotionInput,
  computeEndPromotionUpdate,
  validateExtendPromotionEnd,
  getPromotionStatus,
} from './admin-promotions.ts'

test('parseIstInputToIso: treats dates and datetime-local inputs as IST (+05:30)', () => {
  // 2026-12-26 00:00 IST == 2026-12-25 18:30 UTC
  assert.equal(parseIstInputToIso('2026-12-26', false), '2026-12-25T18:30:00.000Z')
  // 2026-12-26 23:59:59 IST == 2026-12-26 18:29:59 UTC
  assert.equal(parseIstInputToIso('2026-12-26', true), '2026-12-26T18:29:59.000Z')
  // 2026-12-26T10:30 IST == 2026-12-26T05:00:00.000Z
  assert.equal(parseIstInputToIso('2026-12-26T10:30'), '2026-12-26T05:00:00.000Z')
  assert.equal(parseIstInputToIso('not-a-date'), null)
  assert.equal(parseIstInputToIso(''), null)
})

test('validateCreatePromotionInput: validates fields, converts dollars to cents, and rejects end <= start', () => {
  const valid = validateCreatePromotionInput({
    companyId: 'comp-1',
    jobId: 'job-1',
    tier: 'featured',
    highlight: true,
    startsAt: '2026-12-26T10:00',
    endsAt: '2027-01-25T10:00',
    priceDollars: '199.50',
    currency: 'usd',
    contactEmail: 'hiring@example.com',
    notes: 'Launch sponsor',
  })
  assert.equal(valid.ok, true)
  if (valid.ok) {
    assert.equal(valid.data.price_cents, 19950)
    assert.equal(valid.data.currency, 'USD')
    assert.equal(valid.data.starts_at, '2026-12-26T04:30:00.000Z')
    assert.equal(valid.data.ends_at, '2027-01-25T04:30:00.000Z')
  }

  // Missing job
  assert.equal(
    validateCreatePromotionInput({
      companyId: 'comp-1',
      jobId: '',
      tier: 'featured',
      highlight: false,
      startsAt: '2026-12-26T10:00',
      endsAt: '2027-01-25T10:00',
      priceDollars: '199',
      currency: 'USD',
      contactEmail: '',
      notes: '',
    }).ok,
    false
  )

  // End before or equal to start
  assert.equal(
    validateCreatePromotionInput({
      companyId: 'comp-1',
      jobId: 'job-1',
      tier: 'featured',
      highlight: false,
      startsAt: '2026-12-26T10:00',
      endsAt: '2026-12-26T10:00',
      priceDollars: '199',
      currency: 'USD',
      contactEmail: '',
      notes: '',
    }).ok,
    false
  )

  // Negative price
  assert.equal(
    validateCreatePromotionInput({
      companyId: 'comp-1',
      jobId: 'job-1',
      tier: 'featured',
      highlight: false,
      startsAt: '2026-12-26T10:00',
      endsAt: '2027-01-25T10:00',
      priceDollars: '-10',
      currency: 'USD',
      contactEmail: '',
      notes: '',
    }).ok,
    false
  )
})

test('computeEndPromotionUpdate: handles active, scheduled (never leaves ends_at < starts_at), and ended', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0)
  const iso = (ms: number) => new Date(ms).toISOString()

  // Active promotion
  const active = { starts_at: iso(now - 3600_000), ends_at: iso(now + 3600_000) }
  assert.equal(getPromotionStatus(active, now), 'active')
  const endActive = computeEndPromotionUpdate(active, now)
  assert.ok(endActive)
  assert.equal(endActive.starts_at, undefined)
  assert.ok(new Date(endActive.ends_at).getTime() < now)
  assert.ok(new Date(endActive.ends_at).getTime() >= new Date(active.starts_at).getTime())

  // Scheduled promotion (has not started yet)
  const scheduled = { starts_at: iso(now + 24 * 3600_000), ends_at: iso(now + 30 * 24 * 3600_000) }
  assert.equal(getPromotionStatus(scheduled, now), 'scheduled')
  const endScheduled = computeEndPromotionUpdate(scheduled, now)
  assert.ok(endScheduled)
  assert.ok(endScheduled.starts_at)
  assert.equal(endScheduled.starts_at, endScheduled.ends_at)
  assert.equal(
    getPromotionStatus({ starts_at: endScheduled.starts_at!, ends_at: endScheduled.ends_at }, now),
    'ended'
  )

  // Already ended
  const ended = { starts_at: iso(now - 48 * 3600_000), ends_at: iso(now - 3600_000) }
  assert.equal(getPromotionStatus(ended, now), 'ended')
  assert.equal(computeEndPromotionUpdate(ended, now), null)
})

test('validateExtendPromotionEnd: rejects end <= starts_at and parses IST', () => {
  const promo = { starts_at: '2026-12-26T04:30:00.000Z' } // 10:00 IST
  assert.equal(validateExtendPromotionEnd(promo, '2026-12-26T09:00').ok, false)
  const ok = validateExtendPromotionEnd(promo, '2027-02-01T10:00')
  assert.equal(ok.ok, true)
  if (ok.ok) {
    assert.equal(ok.ends_at, '2027-02-01T04:30:00.000Z')
  }
})
