import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key'

let _supabase: SupabaseClient | null = null

/** Browser-safe client (uses anon key, subject to RLS). */
export const supabase = (function getClient(): SupabaseClient {
  if (!_supabase) {
    _supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    })
  }
  return _supabase
})()

/** Server-only client (uses service role, bypasses RLS). */
export function createServerClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
}

/** Check if real Supabase environment variables are configured */
export function isSupabaseConfigured(): boolean {
  return (
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://placeholder.supabase.co' &&
    !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'placeholder-anon-key'
  )
}

export const SUPABASE_PAGE_SIZE = 1000

/**
 * Safety check: log a server-side warning if an unpaginated query hits Supabase's 1,000-row cap.
 */
export function warnIfPageLimitHit(
  rowCount: number,
  context: string,
  limit: number = SUPABASE_PAGE_SIZE
): boolean {
  if (rowCount === limit) {
    console.warn(
      `[supabase] Query in "${context}" returned exactly ${limit} rows without pagination; results may be truncated.`
    )
    return true
  }
  return false
}

/**
 * Fetch all rows from a Supabase query using .range() pagination in chunks of 1,000.
 * Callers should apply a deterministic .order(..., { ascending: true }) tie-breaker (e.g. by id).
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  chunkSize: number = SUPABASE_PAGE_SIZE
): Promise<T[]> {
  const allData: T[] = []
  let from = 0

  while (true) {
    const { data, error } = await fetchPage(from, from + chunkSize - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    allData.push(...data)
    if (data.length < chunkSize) break
    from += chunkSize
  }

  return allData
}
