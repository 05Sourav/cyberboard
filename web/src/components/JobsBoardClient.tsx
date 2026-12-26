'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { FilterState, Job } from '@/lib/types'
import { parseFilters, serializeFilters, dedupeJobs, sortMostRecentJobs } from '@/lib/utils'
import { partitionPromotedJobs, filterJobs, computeFacetedCounts, seededShuffle } from '@/lib/promotions'
import { SearchBar } from '@/components/SearchBar'
import { FilterSidebar } from '@/components/FilterSidebar'
import { MobileFilterDrawer } from '@/components/MobileFilterDrawer'
import { FeaturedBlock } from '@/components/FeaturedBlock'
import { JobCard } from '@/components/JobCard'
import { NewsletterSignup } from '@/components/NewsletterSignup'

interface JobsBoardClientProps {
  initialJobs?: Job[]
  initialCountryCounts?: Record<string, number>
  initialSeed?: number
}

export function JobsBoardClient({
  initialJobs = [],
  initialCountryCounts = {},
  initialSeed = 0.42,
}: JobsBoardClientProps) {
  const searchParams = useSearchParams()

  // Initialize filters from URL or defaults
  const [filters, setFilters] = useState<FilterState>(() => {
    const parsed = parseFilters(searchParams)
    // If no country specified in URL, default to 'Anywhere' to show all listings
    if (!searchParams.get('country')) {
      parsed.country = 'Anywhere'
    }
    return parsed
  })

  const [sortOpen, setSortOpen] = useState(false)
  const [sortSeed] = useState(() => initialSeed)
  const [visibleCount, setVisibleCount] = useState(15)
  const [allJobs, setAllJobs] = useState<Job[]>(initialJobs)
  const [isLoading, setIsLoading] = useState(initialJobs.length === 0)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const fetchLiveJobs = async () => {
    setIsLoading(true)
    setFetchError(null)
    try {
      const res = await fetch('/api/jobs')
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const data = await res.json()
      setAllJobs(dedupeJobs(data.jobs || []))
    } catch (err) {
      console.warn('API fetch failed:', err)
      setFetchError('Could not load jobs right now. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  // Only fetch from /api/jobs on mount if initialJobs were not SSR-hydrated
  useEffect(() => {
    if (initialJobs.length > 0) return
    let isMounted = true
    async function load() {
      try {
        setIsLoading(true)
        setFetchError(null)
        const res = await fetch('/api/jobs')
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const data = await res.json()
        if (isMounted) {
          setAllJobs(dedupeJobs(data.jobs || []))
        }
      } catch (err) {
        console.warn('API fetch failed:', err)
        if (isMounted) {
          setFetchError('Could not load jobs right now. Please try again.')
        }
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }
    load()
    return () => {
      isMounted = false
    }
  }, [initialJobs.length])

  // Handle browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const currentParams = new URLSearchParams(window.location.search)
      setFilters(parseFilters(currentParams))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Sync filter changes to URL after render (never inside a setState updater)
  const hasMountedRef = useRef(false)
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }
    const qs = serializeFilters(filters)
    const target = qs ? `/?${qs}` : '/'
    const current = `${window.location.pathname}${window.location.search}`
    if (target !== current) {
      window.history.replaceState(null, '', target)
    }
  }, [filters])

  const updateFilters = (updated: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...updated, page: 1 }))
  }

  const resetFilters = () => {
    setFilters({
      q: '',
      country: 'Anywhere',
      includeRemote: true,
      category: [],
      level: [],
      workMode: [],
      posted: '',
      salaryOnly: false,
      sort: 'newest',
      page: 1,
    })
  }

  // Single deduped source used by both list and faceted counts
  const dedupedJobs = useMemo(() => dedupeJobs(allJobs), [allJobs])

  // Filter and sort jobs (Supabase live data)
  const filteredJobs = useMemo(() => {
    const filtered = filterJobs(dedupedJobs, filters)
    if (filters.sort === 'salary') {
      return [...filtered].sort((a, b) => (b.salary_min || 0) - (a.salary_min || 0))
    }
    return sortMostRecentJobs(filtered, sortSeed)
  }, [filters, dedupedJobs, sortSeed])

  // Apply promotion placement rules: max 3 pinned, deterministic seeded rotation per page load, 1 per employer, overflow in regular list
  const { pinnedJobs, regularJobs } = useMemo(() => {
    return partitionPromotedJobs(filteredJobs, (items) => seededShuffle(items, sortSeed))
  }, [filteredJobs, sortSeed])

  const visibleRegularJobs = regularJobs.slice(0, visibleCount)
  const remainingCount = Math.max(0, regularJobs.length - visibleCount)

  // Faceted counts for sidebar and country dropdown
  const faceted = useMemo(
    () => computeFacetedCounts(dedupedJobs, filters),
    [dedupedJobs, filters]
  )
  const counts = faceted.sidebar
  const dropdownCountryCounts =
    dedupedJobs.length > 0 ? faceted.countryCounts : initialCountryCounts

  // Distinct companies with at least one active job
  const activeCompanyCount = useMemo(
    () => new Set(dedupedJobs.map((j) => j.companies?.id).filter(Boolean)).size,
    [dedupedJobs]
  )

  // Active filter chips for empty state
  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = []
    if (filters.q) {
      chips.push({
        key: `q-${filters.q}`,
        label: `Search: "${filters.q}"`,
        onRemove: () => updateFilters({ q: '' }),
      })
    }
    if (filters.country && filters.country !== 'Anywhere') {
      chips.push({
        key: `country-${filters.country}`,
        label: filters.country,
        onRemove: () => updateFilters({ country: 'Anywhere' }),
      })
    }
    if (!filters.includeRemote) {
      chips.push({
        key: 'remote-excluded',
        label: 'Excluding remote open',
        onRemove: () => updateFilters({ includeRemote: true }),
      })
    }
    for (const mode of filters.workMode) {
      chips.push({
        key: `mode-${mode}`,
        label: mode,
        onRemove: () =>
          updateFilters({ workMode: filters.workMode.filter((m) => m !== mode) }),
      })
    }
    for (const cat of filters.category) {
      chips.push({
        key: `cat-${cat}`,
        label: cat,
        onRemove: () =>
          updateFilters({ category: filters.category.filter((c) => c !== cat) }),
      })
    }
    for (const lvl of filters.level) {
      chips.push({
        key: `lvl-${lvl}`,
        label: lvl,
        onRemove: () =>
          updateFilters({ level: filters.level.filter((l) => l !== lvl) }),
      })
    }
    if (filters.posted) {
      const postedLabels: Record<string, string> = {
        '1d': 'Past 24 hours',
        '3d': 'Past 3 days',
        '7d': 'Past week',
        '30d': 'Past month',
      }
      chips.push({
        key: `posted-${filters.posted}`,
        label: postedLabels[filters.posted] || filters.posted,
        onRemove: () => updateFilters({ posted: '' }),
      })
    }
    if (filters.salaryOnly) {
      chips.push({
        key: 'salary-only',
        label: 'Salary shown only',
        onRemove: () => updateFilters({ salaryOnly: false }),
      })
    }
    return chips
  }, [filters])

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 md:py-8 flex flex-col w-full">
      {/* Search & Heading Module */}
      <section className="w-full mb-5 md:mb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 pb-4 md:pb-6 border-b border-[#D8E0E6]">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-bold text-[#0F1F2A] leading-tight tracking-tight">
              Cybersecurity jobs, checked daily
            </h1>
            <p className="text-[14px] text-[#58697A] mt-1">
              {isLoading ? (
                'Loading open cybersecurity roles...'
              ) : fetchError ? (
                'Unable to load open roles right now.'
              ) : dedupedJobs.length > 0 && filteredJobs.length === 0 ? (
                'No roles match these filters.'
              ) : (
                <>
                  <span className="font-mono text-[#0F1F2A] font-semibold">
                    {dedupedJobs.length}
                  </span>{' '}
                  open roles from{' '}
                  <span className="font-mono text-[#0F1F2A] font-semibold">{activeCompanyCount}</span>{' '}
                  verified cybersecurity teams.
                </>
              )}
            </p>
            <NewsletterSignup variant="hero" />
          </div>

          {/* Integrated Search Bar */}
          <SearchBar
            query={filters.q}
            selectedCountry={filters.country}
            totalJobs={faceted.countryTotal}
            countryCounts={dropdownCountryCounts}
            onQueryChange={(q) => updateFilters({ q })}
            onCountryChange={(country) => updateFilters({ country })}
          />
        </div>
      </section>

      {/* Mobile filter bottom sheet drawer */}
      <MobileFilterDrawer
        filters={filters}
        counts={counts}
        totalResults={filteredJobs.length}
        onChange={updateFilters}
        onReset={resetFilters}
      />

      {/* Two-Column Feed Grid */}
      <section className="w-full">
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-8 items-start">
          {/* Desktop Filter Sidebar */}
          <div className="hidden lg:block sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain filter-sidebar-scroll pr-1">
            <FilterSidebar
              filters={filters}
              counts={counts}
              onChange={updateFilters}
              onReset={resetFilters}
            />
          </div>

          {/* Main Feed Column */}
          <div className="flex-1 min-w-0">
            {/* Header Strip */}
            <div className="flex justify-between items-center mb-2 md:mb-3">
              <div className="text-[14px] text-[#0F1F2A] font-medium">
                {isLoading ? (
                  'Loading roles...'
                ) : fetchError ? (
                  'Error loading roles'
                ) : (
                  <>
                    <span className="font-mono font-semibold">
                      {filteredJobs.length}
                    </span>{' '}
                    roles · {filters.country}
                  </>
                )}
              </div>

              {/* Sort selector */}
              <div className="relative">
                <button
                  onClick={() => setSortOpen(!sortOpen)}
                  className="inline-flex items-center gap-1.5 bg-white border border-[#D8E0E6] rounded-[6px] px-3 py-1.5 text-[13px] text-[#0F1F2A] hover:bg-[#F3F6F8] transition-colors shadow-xs"
                >
                  <span>
                    Sort: {filters.sort === 'salary' ? 'Highest salary' : 'Most recent'}
                  </span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="text-[#58697A]"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {sortOpen && (
                  <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-[#D8E0E6] rounded-[6px] shadow-lg py-1 z-20">
                    <button
                      onClick={() => {
                        updateFilters({ sort: 'newest' })
                        setSortOpen(false)
                      }}
                      className={`w-full text-left px-3 py-2 text-[13px] ${
                        filters.sort === 'newest'
                          ? 'bg-[#EBF5FF] text-[#1B4F8F] font-semibold'
                          : 'hover:bg-[#F3F6F8]'
                      }`}
                    >
                      Most recent
                    </button>
                    <button
                      onClick={() => {
                        updateFilters({ sort: 'salary' })
                        setSortOpen(false)
                      }}
                      className={`w-full text-left px-3 py-2 text-[13px] ${
                        filters.sort === 'salary'
                          ? 'bg-[#EBF5FF] text-[#1B4F8F] font-semibold'
                          : 'hover:bg-[#F3F6F8]'
                      }`}
                    >
                      Highest salary
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* FEATURED ROLES BLOCK (MAX 3 PINNED) */}
            <FeaturedBlock jobs={pinnedJobs} />

            {/* ALL ROLES SECTION */}
            <div className="mt-4 md:mt-6">
              <div className="font-mono uppercase text-[12px] font-semibold tracking-wider text-[#58697A] mb-1.5 md:mb-2">
                All Roles
              </div>

              {isLoading ? (
                <div className="space-y-2.5">
                  {[...Array(6)].map((_, i) => (
                    <div
                      key={i}
                      className="bg-white border border-[#D8E0E6] rounded-[6px] p-4 flex items-center justify-between gap-4 animate-pulse"
                    >
                      <div className="flex items-center gap-3.5 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-[6px] bg-[#E2E8F0] shrink-0" />
                        <div className="space-y-2 flex-1 max-w-md">
                          <div className="h-4 bg-[#E2E8F0] rounded w-3/4" />
                          <div className="h-3 bg-[#F1F5F9] rounded w-1/2" />
                        </div>
                      </div>
                      <div className="h-8 w-20 bg-[#E2E8F0] rounded shrink-0 hidden sm:block" />
                    </div>
                  ))}
                </div>
              ) : fetchError ? (
                <div className="bg-white border border-[#D8E0E6] rounded-[6px] p-12 text-center my-4">
                  <h3 className="text-[16px] font-semibold text-[#0F1F2A]">Unable to load roles</h3>
                  <p className="text-[14px] text-[#58697A] mt-1 max-w-sm mx-auto">
                    {fetchError}
                  </p>
                  <button
                    onClick={fetchLiveJobs}
                    className="mt-4 px-4 py-2 bg-[#1B4F8F] text-white rounded-[6px] text-[13px] font-medium hover:bg-[#153e70]"
                  >
                    Try again
                  </button>
                </div>
              ) : visibleRegularJobs.length === 0 && pinnedJobs.length === 0 ? (
                <div className="bg-white border border-[#D8E0E6] rounded-[6px] p-12 text-center my-4">
                  <div className="w-12 h-12 rounded-full bg-[#EBF5FF] text-[#1B4F8F] mx-auto flex items-center justify-center mb-3">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </div>
                  <h3 className="text-[16px] font-semibold text-[#0F1F2A]">No roles match these filters</h3>
                  <p className="text-[14px] text-[#58697A] mt-1 max-w-sm mx-auto">
                    Remove a filter below or clear all filters to see open roles.
                  </p>
                  {activeChips.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4 max-w-lg mx-auto">
                      {activeChips.map((chip) => (
                        <button
                          key={chip.key}
                          onClick={chip.onRemove}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3F6F8] border border-[#D8E0E6] text-[12px] text-[#0F1F2A] hover:border-[#1B4F8F] hover:text-[#1B4F8F] transition-colors"
                        >
                          <span>{chip.label}</span>
                          <span aria-hidden="true" className="text-[#58697A]">×</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={resetFilters}
                    className="mt-4 px-4 py-2 bg-[#1B4F8F] text-white rounded-[6px] text-[13px] font-medium hover:bg-[#153e70]"
                  >
                    Clear all filters
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleRegularJobs.map((job) => (
                    <JobCard key={job.id} job={job} />
                  ))}
                </div>
              )}
            </div>

            {/* Pagination Trigger */}
            {remainingCount > 0 && (
              <button
                onClick={() => setVisibleCount((prev) => prev + 10)}
                className="w-full py-3 bg-white border border-[#D8E0E6] text-[#0F1F2A] font-medium rounded-[6px] hover:bg-[#F3F6F8] text-center my-6 text-[14px] transition-colors block shadow-xs"
              >
                Show more ({remainingCount} more roles)
              </button>
            )}

            {/* Freshness Guarantee */}
            <div className="border-t border-[#D8E0E6] py-4 text-center mt-6">
              <p className="font-mono text-[12px] text-[#58697A] tracking-tight">
                Checked daily. Direct apply links.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default JobsBoardClient
