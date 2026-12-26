import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase'
import { analyzeApplyClickRequest } from '@/lib/utils'
import { verifyClickToken } from '@/lib/click-token'

const INACTIVE_JOB_STATUSES = new Set(['expired', 'removed', 'excluded'])

interface JobRedirectRow {
  id: string
  apply_url: string
  status: string
  company_id: string | null
  companies: { slug: string; blocked: boolean } | { slug: string; blocked: boolean }[] | null
}

function unwrapCompany(
  value: JobRedirectRow['companies']
): { slug: string; blocked: boolean } | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] || null : value
}

function getAllowedRefererHosts(): string[] {
  return [
    process.env.NEXT_PUBLIC_SITE_URL || '',
    process.env.SITE_URL || '',
    process.env.VERCEL_URL || '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL || '',
  ].filter(Boolean)
}

async function handleGoRedirect(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await params
  const clickToken = request.nextUrl.searchParams.get('v')
  const jsVerified = verifyClickToken(jobId, clickToken)
  const analysis = analyzeApplyClickRequest(
    request.method,
    request.headers,
    getAllowedRefererHosts()
  )

  let redirectTarget: string | URL = new URL('/', request.url)

  if (isSupabaseConfigured()) {
    try {
      const supabase = createServerClient()
      const { data } = await supabase
        .from('jobs')
        .select('id, apply_url, status, company_id, companies(slug, blocked)')
        .eq('id', jobId)
        .single()

      const job = data as unknown as JobRedirectRow | null

      if (job) {
        const company = unwrapCompany(job.companies)

        if (INACTIVE_JOB_STATUSES.has(job.status)) {
          // Do not log clicks for inactive jobs; redirect to company page or home if blocked
          redirectTarget =
            company && !company.blocked && company.slug
              ? new URL(`/companies/${company.slug}`, request.url)
              : new URL('/', request.url)
        } else {
          redirectTarget = job.apply_url

          if (!analysis.skip) {
            let wasPromoted = false
            try {
              const orFilter = job.company_id
                ? `job_id.eq.${job.id},and(company_id.eq.${job.company_id},job_id.is.null)`
                : `job_id.eq.${job.id}`
              const { data: promoRows, error: promoErr } = await supabase
                .from('active_promotions_public')
                .select('id')
                .or(orFilter)
                .limit(1)
              if (!promoErr && promoRows && promoRows.length > 0) {
                wasPromoted = true
              }
            } catch {
              // Failed promotion lookup must never block redirect or click logging
              wasPromoted = false
            }

            try {
              await supabase.from('events').insert({
                kind: 'apply_click',
                job_id: job.id,
                country:
                  request.headers.get('x-vercel-ip-country') ||
                  request.headers.get('cf-ipcountry') ||
                  null,
                was_promoted: wasPromoted,
                has_site_referer: analysis.has_site_referer,
                sec_fetch_user: analysis.sec_fetch_user,
                sec_fetch_site: analysis.sec_fetch_site,
                ua_family: analysis.ua_family,
                user_agent: analysis.user_agent,
                js_verified: jsVerified,
              })
            } catch {
              // Non-blocking telemetry
            }
          }
        }
      }
    } catch (e) {
      console.error('Failed to handle /go redirect:', e)
    }
  }

  const response = NextResponse.redirect(redirectTarget, { status: 302 })
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return response
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  return handleGoRedirect(request, context)
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  return handleGoRedirect(request, context)
}
