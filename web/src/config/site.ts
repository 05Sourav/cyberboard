/**
 * Global site configuration and contact channels.
 * Single source of truth driven by NEXT_PUBLIC_SITE_URL.
 */

export const siteConfig = {
  name: 'Secruit',
  description: 'A cybersecurity job board listing roles from company career pages.',
  url: process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://secruit.co',
  emails: {
    contact: 'contact@secruit.co',
    employers: 'employers@secruit.co',
    legal: 'legal@secruit.co',
    privacy: 'privacy@secruit.co',
  },
} as const

/**
 * Official launch/deployment date for the NEW badge cutoff.
 * Jobs first seen on or before this date are treated as pre-launch seed data and will NEVER show the NEW badge.
 * Only roles discovered AFTER this timestamp (and within 3 days) qualify for the NEW badge.
 * Set via NEXT_PUBLIC_LAUNCH_DATE in deployment environments or falls back to deployment timestamp.
 */
export const LAUNCH_DATE =
  process.env.NEXT_PUBLIC_LAUNCH_DATE || process.env.LAUNCH_DATE || '2026-11-23T18:00:00Z'

