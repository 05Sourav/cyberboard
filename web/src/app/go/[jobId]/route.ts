import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase'
import { analyzeApplyClickRequest } from '@/lib/utils'
import { verifyClickToken } from '@/lib/click-token'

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

  let applyUrl: string | null = null

  if (isSupabaseConfigured()) {
    try {
      const supabase = createServerClient()
      const { data: job } = await supabase
        .from('jobs')
        .select('id, apply_url')
        .eq('id', jobId)
        .single()

      if (job) {
        applyUrl = job.apply_url

        if (!analysis.skip) {
          try {
            await supabase.from('events').insert({
              kind: 'apply_click',
              job_id: job.id,
              country:
                request.headers.get('x-vercel-ip-country') ||
                request.headers.get('cf-ipcountry') ||
                null,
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
    } catch (e) {
      console.error('Failed to log click event to Supabase:', e)
    }
  }

  const target = applyUrl || new URL('/', request.url)
  const response = NextResponse.redirect(target, { status: 302 })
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
