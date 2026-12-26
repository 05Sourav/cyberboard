import test from 'node:test'
import assert from 'node:assert/strict'
import { computePromotionWindow, formatPromotionTier } from './report.ts'

test('formatPromotionTier: formats known tiers cleanly', () => {
  assert.equal(formatPromotionTier('featured'), 'Featured')
  assert.equal(formatPromotionTier('featured_plus'), 'Featured Plus')
  assert.equal(formatPromotionTier('custom'), 'custom')
})

test('computePromotionWindow: handles active, scheduled, and ended windows', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0)

  const active = computePromotionWindow(
    {
      tier: 'featured_plus',
      starts_at: new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(now + 9 * 24 * 60 * 60 * 1000 + 1000).toISOString(),
    },
    now
  )
  assert.equal(active.status, 'active')
  assert.equal(active.daysRemaining, 10)
  assert.equal(active.tierLabel, 'Featured Plus')
  assert.equal(active.startsLabel, '2026-12-21')
  assert.equal(active.endsLabel, '2027-01-04')

  const scheduled = computePromotionWindow(
    {
      tier: 'featured',
      starts_at: new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(now + 32 * 24 * 60 * 60 * 1000).toISOString(),
    },
    now
  )
  assert.equal(scheduled.status, 'scheduled')
  assert.equal(scheduled.daysRemaining, 32)
  assert.equal(scheduled.tierLabel, 'Featured')

  const ended = computePromotionWindow(
    {
      tier: 'featured',
      starts_at: new Date(now - 40 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString(),
    },
    now
  )
  assert.equal(ended.status, 'ended')
  assert.equal(ended.daysRemaining, 0)
})
