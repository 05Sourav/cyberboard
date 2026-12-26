export type PromotionTier = 'featured' | 'featured_plus'

export const IST_OFFSET = '+05:30'
const DAY_MS = 24 * 60 * 60 * 1000

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/
const DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Parse a date or datetime-local string entered in the admin as India Standard Time (IST, +05:30).
 * Returns a UTC ISO string, or null if invalid.
 */
export function parseIstInputToIso(raw: string | null | undefined, isEndOfDay = false): string | null {
  const value = (raw || '').trim()
  if (!value) return null

  let normalized = value
  if (DATE_ONLY_RE.test(value)) {
    normalized = isEndOfDay
      ? `${value}T23:59:59${IST_OFFSET}`
      : `${value}T00:00:00${IST_OFFSET}`
  } else if (DATETIME_LOCAL_RE.test(value)) {
    const withSeconds = value.length === 16 ? `${value}:00` : value
    normalized = `${withSeconds}${IST_OFFSET}`
  }

  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

/**
 * Format an ISO timestamp in IST (e.g. "26 Dec 2026, 08:30 PM IST").
 */
export function formatIstDisplay(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d) + ' IST'
  )
}

/**
 * Format an ISO timestamp as an IST datetime-local input value ("YYYY-MM-DDTHH:mm").
 */
export function toIstDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
  const hh = get('hour') === '24' ? '00' : get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${hh}:${get('minute')}`
}

export interface CreatePromotionRawInput {
  companyId: string
  jobId: string
  tier: string
  highlight: boolean
  startsAt: string
  endsAt: string
  priceDollars: string
  currency: string
  contactEmail: string
  notes: string
}

export interface ValidatedPromotionInsert {
  company_id: string
  job_id: string
  tier: PromotionTier
  highlight: boolean
  starts_at: string
  ends_at: string
  price_cents: number | null
  currency: string
  contact_email: string | null
  notes: string | null
}

export function validateCreatePromotionInput(
  input: CreatePromotionRawInput
): { ok: true; data: ValidatedPromotionInsert } | { ok: false; error: string } {
  const companyId = (input.companyId || '').trim()
  const jobId = (input.jobId || '').trim()
  const tier = (input.tier || '').trim()
  const currency = ((input.currency || 'USD').trim() || 'USD').toUpperCase()
  const contactEmail = (input.contactEmail || '').trim()
  const notes = (input.notes || '').trim()

  if (!companyId) return { ok: false, error: 'Company is required.' }
  if (!jobId) return { ok: false, error: 'Job is required.' }
  if (tier !== 'featured' && tier !== 'featured_plus') {
    return { ok: false, error: 'Tier must be Featured or Featured Plus.' }
  }

  const startsAtIso = parseIstInputToIso(input.startsAt, false)
  const endsAtIso = parseIstInputToIso(input.endsAt, true)
  if (!startsAtIso) return { ok: false, error: 'Valid start date (IST) is required.' }
  if (!endsAtIso) return { ok: false, error: 'Valid end date (IST) is required.' }

  if (new Date(endsAtIso).getTime() <= new Date(startsAtIso).getTime()) {
    return { ok: false, error: 'End date must be after start date.' }
  }

  let priceCents: number | null = null
  const priceStr = (input.priceDollars || '').trim()
  if (priceStr !== '') {
    const parsed = Number(priceStr)
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { ok: false, error: 'Price must be a non-negative number in dollars.' }
    }
    priceCents = Math.round(parsed * 100)
  }

  if (contactEmail && !EMAIL_RE.test(contactEmail)) {
    return { ok: false, error: 'Contact email is not valid.' }
  }

  return {
    ok: true,
    data: {
      company_id: companyId,
      job_id: jobId,
      tier,
      highlight: Boolean(input.highlight),
      starts_at: startsAtIso,
      ends_at: endsAtIso,
      price_cents: priceCents,
      currency,
      contact_email: contactEmail || null,
      notes: notes || null,
    },
  }
}

export function getPromotionStatus(
  promo: { starts_at: string; ends_at: string },
  nowMs: number = Date.now()
): 'active' | 'scheduled' | 'ended' {
  const startMs = new Date(promo.starts_at).getTime()
  const endMs = new Date(promo.ends_at).getTime()
  if (nowMs < startMs) return 'scheduled'
  if (nowMs > endMs) return 'ended'
  return 'active'
}

/**
 * Compute the DB update payload when ending a promotion.
 * Never deletes, and never leaves ends_at < starts_at:
 * - If scheduled (now < starts_at): set both starts_at and ends_at to (now - 1s) so it is immediately ended with ends_at === starts_at.
 * - If active: set ends_at to (now - 1s) (clamped >= starts_at).
 * - If already ended: returns null (no-op).
 */
export function computeEndPromotionUpdate(
  promo: { starts_at: string; ends_at: string },
  nowMs: number = Date.now()
): { starts_at?: string; ends_at: string } | null {
  const startMs = new Date(promo.starts_at).getTime()
  const endMs = new Date(promo.ends_at).getTime()

  if (nowMs > endMs) {
    return null
  }

  const endedAtMs = nowMs - 1000
  const endedAtIso = new Date(endedAtMs).toISOString()

  if (endedAtMs < startMs) {
    return {
      starts_at: endedAtIso,
      ends_at: endedAtIso,
    }
  }

  return {
    ends_at: endedAtIso,
  }
}

/**
 * Compute a new ends_at ISO string when extending a promotion by a new IST date/datetime.
 * Validates that the new end is strictly after starts_at.
 */
export function validateExtendPromotionEnd(
  promo: { starts_at: string },
  newEndsAtIst: string
): { ok: true; ends_at: string } | { ok: false; error: string } {
  const endsAtIso = parseIstInputToIso(newEndsAtIst, true)
  if (!endsAtIso) {
    return { ok: false, error: 'Valid new end date (IST) is required.' }
  }
  const startMs = new Date(promo.starts_at).getTime()
  const endMs = new Date(endsAtIso).getTime()
  if (endMs <= startMs) {
    return { ok: false, error: 'End date must be after start date.' }
  }
  return { ok: true, ends_at: endsAtIso }
}

/**
 * Default end date (+days from starts_at) helper for UI convenience.
 */
export function addDaysIso(iso: string, days: number): string {
  const ms = new Date(iso).getTime()
  if (Number.isNaN(ms)) return iso
  return new Date(ms + days * DAY_MS).toISOString()
}
