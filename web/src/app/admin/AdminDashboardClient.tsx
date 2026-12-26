'use client'

import React, { useState, useTransition } from 'react'
import {
  toggleCompanyBlockAction,
  resolveRemovalRequestAction,
  createPromotionAction,
  extendPromotionAction,
  endPromotionAction,
  signOutAdminAction,
} from './actions'
import { filterActivePromotions } from '@/lib/promotions'
import {
  addDaysIso,
  formatIstDisplay,
  getPromotionStatus,
  toIstDateTimeLocalValue,
} from '@/lib/admin-promotions'

interface ActiveJobOption {
  id: string
  company_id: string
  title: string
  location: string | null
}

interface Props {
  adminEmail: string
  companies: any[]
  activeJobs: ActiveJobOption[]
  companiesWithActiveJobs: number
  promotions: any[]
  removals: any[]
  lastRun: any | null
}

export function AdminDashboardClient({
  adminEmail,
  companies: initialCompanies,
  activeJobs,
  companiesWithActiveJobs,
  promotions: initialPromotions,
  removals: initialRemovals,
  lastRun,
}: Props) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'companies' | 'promotions' | 'removals'>('dashboard')
  const [companies, setCompanies] = useState(initialCompanies)
  const [promotions, setPromotions] = useState(initialPromotions)
  const [removals, setRemovals] = useState(initialRemovals)
  const [isPending, startTransition] = useTransition()

  // Promotion form & inline action state
  const [promoCompanyId, setPromoCompanyId] = useState('')
  const [promoJobId, setPromoJobId] = useState('')
  const [promoTier, setPromoTier] = useState<'featured' | 'featured_plus'>('featured')
  const [promoHighlight, setPromoHighlight] = useState(false)
  const [promoStartsAt, setPromoStartsAt] = useState(() =>
    toIstDateTimeLocalValue(new Date().toISOString())
  )
  const [promoEndsAt, setPromoEndsAt] = useState(() =>
    toIstDateTimeLocalValue(addDaysIso(new Date().toISOString(), 30))
  )
  const [promoPriceDollars, setPromoPriceDollars] = useState('199')
  const [promoCurrency, setPromoCurrency] = useState('USD')
  const [promoEmail, setPromoEmail] = useState('')
  const [promoNotes, setPromoNotes] = useState('')
  const [promoError, setPromoError] = useState<string | null>(null)
  const [promoSuccess, setPromoSuccess] = useState<string | null>(null)
  const [extendingId, setExtendingId] = useState<string | null>(null)
  const [extendEndsAt, setExtendEndsAt] = useState('')
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null)
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null)

  const jobsForSelectedCompany = promoCompanyId
    ? activeJobs.filter((j) => j.company_id === promoCompanyId)
    : []

  const handleCreatePromotion = (e: React.FormEvent) => {
    e.preventDefault()
    setPromoError(null)
    setPromoSuccess(null)
    startTransition(async () => {
      const res = await createPromotionAction({
        companyId: promoCompanyId,
        jobId: promoJobId,
        tier: promoTier,
        highlight: promoHighlight,
        startsAt: promoStartsAt,
        endsAt: promoEndsAt,
        priceDollars: promoPriceDollars,
        currency: promoCurrency,
        contactEmail: promoEmail,
        notes: promoNotes,
      })
      if (!res.ok) {
        setPromoError(res.error)
        return
      }
      setPromotions((prev) => [res.promotion, ...prev])
      setPromoJobId('')
      setPromoEmail('')
      setPromoNotes('')
      setPromoSuccess('Promotion created.')
    })
  }

  const handleExtendPromotion = (promotionId: string) => {
    setRowError(null)
    startTransition(async () => {
      const res = await extendPromotionAction(promotionId, extendEndsAt)
      if (!res.ok) {
        setRowError({ id: promotionId, message: res.error })
        return
      }
      setPromotions((prev) => prev.map((p) => (p.id === promotionId ? res.promotion : p)))
      setExtendingId(null)
      setExtendEndsAt('')
      setPromoSuccess('Promotion end date updated.')
    })
  }

  const handleEndPromotion = (promotionId: string) => {
    setRowError(null)
    startTransition(async () => {
      const res = await endPromotionAction(promotionId)
      if (!res.ok) {
        setRowError({ id: promotionId, message: res.error })
        return
      }
      setPromotions((prev) => prev.map((p) => (p.id === promotionId ? res.promotion : p)))
      setPromoSuccess('Promotion ended.')
    })
  }

  const handleCopyReportLink = (promoId: string, token: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    navigator.clipboard.writeText(`${origin}/report/${token}`)
    setCopiedTokenId(promoId)
    setTimeout(() => setCopiedTokenId(null), 2000)
  }

  const handleToggleBlock = (id: string, currentlyBlocked: boolean) => {
    startTransition(async () => {
      try {
        await toggleCompanyBlockAction(id, currentlyBlocked)
        setCompanies((prev) =>
          prev.map((c) => (c.id === id ? { ...c, blocked: !currentlyBlocked } : c))
        )
      } catch (err: any) {
        alert(err?.message || 'Failed to update company')
      }
    })
  }

  const handleResolveRemoval = (id: string, block: boolean, name: string) => {
    startTransition(async () => {
      try {
        await resolveRemovalRequestAction(id, block, name)
        setRemovals((prev) => prev.filter((r) => r.id !== id))
        if (block) {
          setCompanies((prev) =>
            prev.map((c) => (c.name.toLowerCase() === name.toLowerCase() ? { ...c, blocked: true } : c))
          )
        }
      } catch (err: any) {
        alert(err?.message || 'Failed to resolve request')
      }
    })
  }

  const activePromotionsCount = filterActivePromotions(promotions).length

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col gap-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#D8E0E6]">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B7A4B]" />
            <h1 className="text-[24px] font-bold text-[#0F1F2A]">Secruit Admin Console</h1>
          </div>
          <p className="text-[13px] text-[#58697A] font-mono mt-0.5">
            Logged in as <span className="text-[#0F1F2A] font-semibold">{adminEmail}</span>
          </p>
        </div>

        <form action={signOutAdminAction}>
          <button
            type="submit"
            className="px-3 py-1.5 bg-white border border-[#D8E0E6] text-[#0F1F2A] hover:bg-[#F3F6F8] rounded-lg text-[13px] font-medium"
          >
            Sign Out
          </button>
        </form>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#D8E0E6] pb-2">
        {(['dashboard', 'companies', 'promotions', 'removals'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-[13px] font-medium rounded-lg capitalize transition-colors ${
              activeTab === tab
                ? 'bg-[#1B4F8F] text-white'
                : 'text-[#58697A] hover:text-[#0F1F2A] hover:bg-[#F3F6F8]'
            }`}
          >
            {tab}
            {tab === 'removals' && removals.length > 0 && (
              <span className="ml-2 px-1.5 py-0.2 bg-[#C2410C] text-white rounded-full text-[10px]">
                {removals.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab 1: Dashboard */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D8E0E6] rounded-xl p-5">
              <div className="text-[12px] font-mono uppercase text-[#58697A] mb-1">Total Employers</div>
              <div className="text-[28px] font-bold text-[#0F1F2A]">{companiesWithActiveJobs}</div>
              <div className="text-[12px] text-[#58697A] mt-1">
                with active roles · {companies.length} in roster · {companies.filter((c) => c.blocked).length} blocked
              </div>
            </div>
            <div className="bg-white border border-[#D8E0E6] rounded-xl p-5">
              <div className="text-[12px] font-mono uppercase text-[#58697A] mb-1">Active Promotions</div>
              <div className="text-[28px] font-bold text-[#C2410C]">{activePromotionsCount}</div>
              <div className="text-[12px] text-[#58697A] mt-1">Paid sponsored slots</div>
            </div>
            <div className="bg-white border border-[#D8E0E6] rounded-xl p-5">
              <div className="text-[12px] font-mono uppercase text-[#58697A] mb-1">Pending Removals</div>
              <div className="text-[28px] font-bold text-[#0F1F2A]">{removals.length}</div>
              <div className="text-[12px] text-[#58697A] mt-1">Open requests</div>
            </div>
            <div className="bg-white border border-[#D8E0E6] rounded-xl p-5">
              <div className="text-[12px] font-mono uppercase text-[#58697A] mb-1">Last Pipeline Sync</div>
              {lastRun?.finished_at ? (() => {
                const hoursAgo = Math.floor((Date.now() - new Date(lastRun.finished_at).getTime()) / 3600000)
                const isStale = hoursAgo > 8
                return (
                  <>
                    <div className={`text-[16px] font-mono font-semibold truncate ${isStale ? 'text-[#C2410C]' : 'text-[#0B7A4B]'}`}>
                      {isStale ? '⚠️ ' : ''}{hoursAgo}h ago
                    </div>
                    <div className="text-[12px] text-[#58697A] mt-1">
                      {lastRun.jobs_active} active roles{isStale ? ' · Sync overdue' : ''}
                    </div>
                  </>
                )
              })() : (
                <>
                  <div className="text-[16px] font-mono font-semibold text-[#C2410C]">Never</div>
                  <div className="text-[12px] text-[#58697A] mt-1">No run logged</div>
                </>
              )}
            </div>
          </div>

          {lastRun?.errors && lastRun.errors.length > 0 && (
            <div className="bg-white border border-[#D8E0E6] rounded-xl p-5">
              <h3 className="text-[14px] font-semibold text-[#0F1F2A] mb-3">Recent Pipeline Warnings / Errors</h3>
              <div className="space-y-1.5 max-h-48 overflow-y-auto font-mono text-[12px]">
                {lastRun.errors.map((e: any, idx: number) => (
                  <div key={idx} className="text-[#58697A]">
                    <span className="text-[#C2410C] font-semibold">{e.company}:</span> {e.error || e.warning}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Companies */}
      {activeTab === 'companies' && (
        <div className="bg-white border border-[#D8E0E6] rounded-xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-[#D8E0E6] flex justify-between items-center">
            <span className="font-semibold text-[14px]">Ingested Employers ({companies.length})</span>
          </div>
          <div className="divide-y divide-[#D8E0E6]">
            {companies.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[14px] text-[#0F1F2A]">{c.name}</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F3F6F8] text-[#58697A]">
                      {c.ats}
                    </span>
                    {c.blocked && (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FDF2F2] text-[#991B1B] font-semibold">
                        BLOCKED
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-[#58697A] font-mono mt-0.5">
                    slug: {c.slug} · domain: {c.domain || 'none'}
                  </div>
                </div>

                <button
                  onClick={() => handleToggleBlock(c.id, c.blocked)}
                  disabled={isPending}
                  className={`px-3 py-1.5 rounded text-[12px] font-medium transition-colors ${
                    c.blocked
                      ? 'bg-[#EBF7F0] text-[#0B7A4B] hover:bg-[#d6f0e1]'
                      : 'bg-[#FDF2F2] text-[#991B1B] hover:bg-[#fde2e2]'
                  }`}
                >
                  {c.blocked ? 'Unblock Company' : 'Block from Sync'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Promotions */}
      {activeTab === 'promotions' && (
        <div className="space-y-6">
          {/* Create Promotion Form */}
          <form
            onSubmit={handleCreatePromotion}
            className="bg-white border border-[#D8E0E6] rounded-xl p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[15px] text-[#0F1F2A]">Create Promotion</h3>
              <span className="font-mono text-[11px] text-[#58697A]">
                All dates/times are in India Time (IST)
              </span>
            </div>

            {promoError && (
              <div className="text-[13px] text-[#991B1B] bg-[#FDF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {promoError}
              </div>
            )}
            {promoSuccess && (
              <div className="text-[13px] text-[#0B7A4B] bg-[#EBF7F0] border border-[#BCE3CC] rounded-lg px-3 py-2">
                {promoSuccess}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Company *</label>
                <select
                  required
                  value={promoCompanyId}
                  onChange={(e) => {
                    setPromoCompanyId(e.target.value)
                    setPromoJobId('')
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] bg-white"
                >
                  <option value="">Select company...</option>
                  {companies
                    .filter((c) => !c.blocked)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Active Job *</label>
                <select
                  required
                  disabled={!promoCompanyId}
                  value={promoJobId}
                  onChange={(e) => setPromoJobId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] bg-white disabled:bg-[#F3F6F8]"
                >
                  <option value="">
                    {!promoCompanyId
                      ? 'Select a company first'
                      : jobsForSelectedCompany.length === 0
                      ? 'No active jobs for this company'
                      : 'Select job...'}
                  </option>
                  {jobsForSelectedCompany.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} {j.location ? `(${j.location})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Tier *</label>
                <select
                  value={promoTier}
                  onChange={(e) => {
                    const nextTier = e.target.value as 'featured' | 'featured_plus'
                    setPromoTier(nextTier)
                    setPromoPriceDollars(nextTier === 'featured_plus' ? '399' : '199')
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] bg-white"
                >
                  <option value="featured">Featured</option>
                  <option value="featured_plus">Featured Plus</option>
                </select>
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-[13px] text-[#0F1F2A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoHighlight}
                    onChange={(e) => setPromoHighlight(e.target.checked)}
                    className="accent-[#C2410C]"
                  />
                  <span>Stronger orange highlight styling</span>
                </label>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Start (IST) *</label>
                <input
                  type="datetime-local"
                  required
                  value={promoStartsAt}
                  onChange={(e) => setPromoStartsAt(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] font-mono"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">End (IST) *</label>
                <input
                  type="datetime-local"
                  required
                  value={promoEndsAt}
                  onChange={(e) => setPromoEndsAt(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] font-mono"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Price (dollars)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={promoPriceDollars}
                  onChange={(e) => setPromoPriceDollars(e.target.value)}
                  placeholder="199"
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] font-mono"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Currency</label>
                <input
                  type="text"
                  value={promoCurrency}
                  onChange={(e) => setPromoCurrency(e.target.value.toUpperCase())}
                  placeholder="USD"
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px] font-mono uppercase"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Contact Email</label>
                <input
                  type="email"
                  value={promoEmail}
                  onChange={(e) => setPromoEmail(e.target.value)}
                  placeholder="hiring@company.com"
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#0F1F2A] mb-1">Notes</label>
                <input
                  type="text"
                  value={promoNotes}
                  onChange={(e) => setPromoNotes(e.target.value)}
                  placeholder="Internal notes (invoice ref, etc.)"
                  className="w-full h-10 px-3 rounded-lg border border-[#D8E0E6] text-[13px]"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 bg-[#1B4F8F] hover:bg-[#153e70] text-white rounded-lg text-[13px] font-medium disabled:opacity-60"
              >
                {isPending ? 'Saving...' : 'Create Promotion'}
              </button>
            </div>
          </form>

          {/* Promotions List */}
          <div className="bg-white border border-[#D8E0E6] rounded-xl p-5 shadow-xs">
            <h3 className="font-semibold text-[14px] text-[#0F1F2A] mb-4">
              Active & Historical Promotions ({promotions.length})
            </h3>
            {promotions.length === 0 ? (
              <p className="text-[13px] text-[#58697A]">No promotions currently configured in the database.</p>
            ) : (
              <div className="divide-y divide-[#D8E0E6]">
                {promotions.map((p) => {
                  const status = getPromotionStatus(p)
                  const statusBadge =
                    status === 'active'
                      ? 'bg-[#EBF7F0] text-[#0B7A4B]'
                      : status === 'scheduled'
                      ? 'bg-[#EBF5FF] text-[#1B4F8F]'
                      : 'bg-[#F3F6F8] text-[#58697A]'
                  const priceLabel =
                    p.price_cents != null
                      ? `${p.currency || 'USD'} ${(p.price_cents / 100).toFixed(2)}`
                      : 'No price'
                  const roleLabel = p.jobs?.title || (p.job_id ? 'Promoted role' : 'All roles')

                  return (
                    <div key={p.id} className="py-4 flex flex-col gap-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[14px] text-[#0F1F2A]">
                              {p.companies?.name || 'Company'} — {roleLabel}
                            </span>
                            <span className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded font-bold ${statusBadge}`}>
                              {status}
                            </span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FFF4EC] text-[#C2410C] font-semibold">
                              {p.tier}{p.highlight ? ' · highlight' : ''}
                            </span>
                          </div>
                          <div className="text-[12px] text-[#58697A] font-mono mt-1">
                            Start: {formatIstDisplay(p.starts_at)} · End: {formatIstDisplay(p.ends_at)} · {priceLabel}
                          </div>
                          {(p.contact_email || p.notes) && (
                            <div className="text-[12px] text-[#58697A] mt-0.5">
                              {p.contact_email && <span>{p.contact_email}</span>}
                              {p.contact_email && p.notes && <span> · </span>}
                              {p.notes && <span>{p.notes}</span>}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {p.report_token && (
                            <button
                              type="button"
                              onClick={() => handleCopyReportLink(p.id, p.report_token)}
                              className="px-2.5 py-1.5 rounded border border-[#D8E0E6] bg-white hover:bg-[#F3F6F8] text-[12px] font-medium text-[#0F1F2A]"
                            >
                              {copiedTokenId === p.id ? 'Copied!' : 'Copy report link'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => {
                              setRowError((prev) => (prev?.id === p.id ? null : prev))
                              setExtendingId(extendingId === p.id ? null : p.id)
                              setExtendEndsAt(toIstDateTimeLocalValue(addDaysIso(p.ends_at, 7)))
                            }}
                            className="px-2.5 py-1.5 rounded border border-[#D8E0E6] bg-white hover:bg-[#F3F6F8] text-[12px] font-medium text-[#1B4F8F]"
                          >
                            Extend
                          </button>
                          {status !== 'ended' && (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleEndPromotion(p.id)}
                              className="px-2.5 py-1.5 rounded bg-[#FDF2F2] hover:bg-[#fde2e2] text-[12px] font-medium text-[#991B1B]"
                            >
                              End
                            </button>
                          )}
                        </div>
                      </div>

                      {rowError && rowError.id === p.id && (
                        <div className="text-[12px] text-[#991B1B] bg-[#FDF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                          {rowError.message}
                        </div>
                      )}

                      {extendingId === p.id && (
                        <div className="flex flex-wrap items-center gap-2 bg-[#F8FAFC] border border-[#D8E0E6] rounded-lg p-3">
                          <label className="text-[12px] font-medium text-[#0F1F2A]">
                            New End (IST):
                          </label>
                          <input
                            type="datetime-local"
                            value={extendEndsAt}
                            onChange={(e) => setExtendEndsAt(e.target.value)}
                            className="h-9 px-2.5 rounded border border-[#D8E0E6] text-[12px] font-mono bg-white"
                          />
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleExtendPromotion(p.id)}
                            className="px-3 py-1.5 rounded bg-[#1B4F8F] hover:bg-[#153e70] text-white text-[12px] font-medium"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtendingId(null)}
                            className="px-3 py-1.5 rounded border border-[#D8E0E6] bg-white text-[12px] text-[#58697A]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Removals */}
      {activeTab === 'removals' && (
        <div className="bg-white border border-[#D8E0E6] rounded-xl p-5 shadow-xs">
          <h3 className="font-semibold text-[14px] text-[#0F1F2A] mb-4">Removal Requests ({removals.length})</h3>
          {removals.length === 0 ? (
            <p className="text-[13px] text-[#58697A]">No open removal requests.</p>
          ) : (
            <div className="space-y-4">
              {removals.map((r) => (
                <div key={r.id} className="p-4 bg-[#F8FAFC] border border-[#D8E0E6] rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-[14px] text-[#0F1F2A]">{r.company_name}</div>
                    <div className="text-[12px] text-[#58697A] font-mono mt-0.5">
                      Requester: {r.contact_email} · Received: {new Date(r.created_at).toLocaleString()}
                    </div>
                    {r.message && (
                      <p className="text-[13px] text-[#0F1F2A] mt-2 italic bg-white p-2 rounded border border-[#D8E0E6]">
                        "{r.message}"
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleResolveRemoval(r.id, false, r.company_name)}
                      disabled={isPending}
                      className="px-3 py-1.5 bg-white border border-[#D8E0E6] text-[#0F1F2A] hover:bg-[#F3F6F8] rounded text-[12px]"
                    >
                      Dismiss
                    </button>
                    <button
                      onClick={() => handleResolveRemoval(r.id, true, r.company_name)}
                      disabled={isPending}
                      className="px-3 py-1.5 bg-[#991B1B] text-white hover:bg-[#7f1d1d] rounded text-[12px] font-medium"
                    >
                      Block Company & Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

