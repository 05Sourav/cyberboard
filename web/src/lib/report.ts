export interface PromotionSummaryInput {
  tier: string
  starts_at: string
  ends_at: string
}

export interface PromotionWindowMeta {
  tierLabel: string
  startsLabel: string
  endsLabel: string
  status: 'scheduled' | 'active' | 'ended'
  daysRemaining: number
}

const DAY_MS = 24 * 60 * 60 * 1000

export function formatPromotionDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toISOString().slice(0, 10)
}

export function formatPromotionTier(tier: string): string {
  if (tier === 'featured_plus') return 'Featured Plus'
  if (tier === 'featured') return 'Featured'
  return tier
}

export function computePromotionWindow(
  promo: PromotionSummaryInput,
  nowMs: number = Date.now()
): PromotionWindowMeta {
  const startMs = new Date(promo.starts_at).getTime()
  const endMs = new Date(promo.ends_at).getTime()

  let status: PromotionWindowMeta['status'] = 'active'
  if (nowMs < startMs) {
    status = 'scheduled'
  } else if (nowMs > endMs) {
    status = 'ended'
  }

  const remainingMs = endMs - nowMs
  const daysRemaining = remainingMs > 0 ? Math.ceil(remainingMs / DAY_MS) : 0

  return {
    tierLabel: formatPromotionTier(promo.tier),
    startsLabel: formatPromotionDate(promo.starts_at),
    endsLabel: formatPromotionDate(promo.ends_at),
    status,
    daysRemaining,
  }
}
