'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAdminSession } from '@/lib/admin-auth'
import { createServerClient } from '@/lib/supabase'
import {
  CreatePromotionRawInput,
  computeEndPromotionUpdate,
  validateCreatePromotionInput,
  validateExtendPromotionEnd,
} from '@/lib/admin-promotions'

function revalidateJobsCache() {
  revalidateTag('jobs', 'max')
  revalidatePath('/')
  revalidatePath('/admin')
}

export async function toggleCompanyBlockAction(companyId: string, currentlyBlocked: boolean) {
  const auth = await verifyAdminSession()
  if (!auth.authorized) {
    throw new Error('Unauthorized')
  }

  const supabase = createServerClient()
  const nextBlocked = !currentlyBlocked

  const { error } = await supabase
    .from('companies')
    .update({ blocked: nextBlocked })
    .eq('id', companyId)

  if (error) throw new Error(error.message)

  // If blocked, also mark all its jobs as removed
  if (nextBlocked) {
    await supabase
      .from('jobs')
      .update({ status: 'removed' })
      .eq('company_id', companyId)
  }

  revalidateJobsCache()
  return { success: true, blocked: nextBlocked }
}

export async function resolveRemovalRequestAction(
  requestId: string,
  blockCompany: boolean,
  companyName: string
) {
  const auth = await verifyAdminSession()
  if (!auth.authorized) {
    throw new Error('Unauthorized')
  }

  const supabase = createServerClient()

  // Mark removal request as resolved
  await supabase
    .from('removal_requests')
    .update({ status: 'resolved' })
    .eq('id', requestId)

  // If requested, block the company in companies table
  if (blockCompany && companyName) {
    const { data: comp } = await supabase
      .from('companies')
      .select('id')
      .ilike('name', companyName.trim())
      .maybeSingle()

    if (comp) {
      await supabase
        .from('companies')
        .update({ blocked: true })
        .eq('id', comp.id)

      await supabase
        .from('jobs')
        .update({ status: 'removed' })
        .eq('company_id', comp.id)
    }
  }

  revalidateJobsCache()
  return { success: true }
}

export async function createPromotionAction(input: CreatePromotionRawInput) {
  const auth = await verifyAdminSession()
  if (!auth.authorized) {
    return { ok: false as const, error: 'Unauthorized' }
  }

  const parsed = validateCreatePromotionInput(input)
  if (!parsed.ok) {
    return { ok: false as const, error: parsed.error }
  }

  const supabase = createServerClient()

  // Verify the job exists, belongs to the selected company, and is active
  const { data: job, error: jobErr } = await supabase
    .from('jobs')
    .select('id, company_id, status')
    .eq('id', parsed.data.job_id)
    .maybeSingle()

  if (jobErr) {
    return { ok: false as const, error: jobErr.message }
  }
  if (!job) {
    return { ok: false as const, error: 'Selected job was not found.' }
  }
  if (job.company_id !== parsed.data.company_id) {
    return { ok: false as const, error: 'Selected job does not belong to that company.' }
  }
  if (job.status !== 'active') {
    return { ok: false as const, error: 'Selected job must be active to promote.' }
  }

  const { data: created, error } = await supabase
    .from('promotions')
    .insert(parsed.data)
    .select('id, company_id, job_id, tier, highlight, starts_at, ends_at, price_cents, currency, contact_email, notes, report_token, companies(name), jobs(title)')
    .single()

  if (error) {
    return { ok: false as const, error: error.message }
  }

  revalidateJobsCache()
  return { ok: true as const, promotion: created }
}

export async function extendPromotionAction(promotionId: string, newEndsAtIst: string) {
  const auth = await verifyAdminSession()
  if (!auth.authorized) {
    return { ok: false as const, error: 'Unauthorized' }
  }

  const id = (promotionId || '').trim()
  if (!id) {
    return { ok: false as const, error: 'Promotion ID is required.' }
  }

  const supabase = createServerClient()
  const { data: existing, error: fetchErr } = await supabase
    .from('promotions')
    .select('id, starts_at, ends_at')
    .eq('id', id)
    .maybeSingle()

  if (fetchErr) {
    return { ok: false as const, error: fetchErr.message }
  }
  if (!existing) {
    return { ok: false as const, error: 'Promotion not found.' }
  }

  const validated = validateExtendPromotionEnd(existing, newEndsAtIst)
  if (!validated.ok) {
    return { ok: false as const, error: validated.error }
  }

  const { data: updated, error } = await supabase
    .from('promotions')
    .update({ ends_at: validated.ends_at })
    .eq('id', id)
    .select('id, company_id, job_id, tier, highlight, starts_at, ends_at, price_cents, currency, contact_email, notes, report_token, companies(name), jobs(title)')
    .single()

  if (error) {
    return { ok: false as const, error: error.message }
  }

  revalidateJobsCache()
  return { ok: true as const, promotion: updated }
}

export async function endPromotionAction(promotionId: string) {
  const auth = await verifyAdminSession()
  if (!auth.authorized) {
    return { ok: false as const, error: 'Unauthorized' }
  }

  const id = (promotionId || '').trim()
  if (!id) {
    return { ok: false as const, error: 'Promotion ID is required.' }
  }

  const supabase = createServerClient()
  const { data: existing, error: fetchErr } = await supabase
    .from('promotions')
    .select('id, starts_at, ends_at')
    .eq('id', id)
    .maybeSingle()

  if (fetchErr) {
    return { ok: false as const, error: fetchErr.message }
  }
  if (!existing) {
    return { ok: false as const, error: 'Promotion not found.' }
  }

  const updatePayload = computeEndPromotionUpdate(existing)
  if (!updatePayload) {
    return { ok: false as const, error: 'Promotion has already ended.' }
  }

  const { data: updated, error } = await supabase
    .from('promotions')
    .update(updatePayload)
    .eq('id', id)
    .select('id, company_id, job_id, tier, highlight, starts_at, ends_at, price_cents, currency, contact_email, notes, report_token, companies(name), jobs(title)')
    .single()

  if (error) {
    return { ok: false as const, error: error.message }
  }

  revalidateJobsCache()
  return { ok: true as const, promotion: updated }
}

export async function signOutAdminAction() {
  const cookieStore = await cookies()
  cookieStore.delete({ name: 'sb-admin-token', path: '/admin' })
  redirect('/admin/login')
}
