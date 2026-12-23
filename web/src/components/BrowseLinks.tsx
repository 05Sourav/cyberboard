import React from 'react'
import Link from 'next/link'
import { getActiveJobBoardData } from '@/lib/jobs-data'

function toSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

const TOP_COUNTRIES_LIMIT = 8

export async function BrowseLinks() {
  const { jobs, countryCounts } = await getActiveJobBoardData()

  const roleCounts: Record<string, number> = {}
  for (const job of jobs) {
    if (job.category) {
      roleCounts[job.category] = (roleCounts[job.category] || 0) + 1
    }
  }

  const roles = Object.entries(roleCounts)
    .filter(([, count]) => count >= 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

  const countries = Object.entries(countryCounts)
    .filter(([, count]) => count >= 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

  if (roles.length === 0 && countries.length === 0) {
    return null
  }

  const topCountries = countries.slice(0, TOP_COUNTRIES_LIMIT)
  const restCountries = countries.slice(TOP_COUNTRIES_LIMIT)

  return (
    <section
      aria-label="Browse jobs by role and country"
      className="max-w-7xl mx-auto px-4 sm:px-8 pb-6 w-full"
    >
      <div className="border-t border-[#D8E0E6] pt-5 space-y-4">
        {roles.length > 0 && (
          <div>
            <h2 className="font-mono text-[11px] uppercase font-semibold tracking-wider text-[#58697A] mb-2">
              Browse by role
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {roles.map(([role, count]) => (
                <Link
                  key={role}
                  href={`/jobs/role/${toSlug(role)}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-white border border-[#D8E0E6] text-[12px] text-[#0F1F2A] hover:border-[#1B4F8F] hover:text-[#1B4F8F] transition-colors"
                >
                  <span>{role}</span>
                  <span className="font-mono text-[10px] text-[#58697A]">{count}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {countries.length > 0 && (
          <div>
            <h2 className="font-mono text-[11px] uppercase font-semibold tracking-wider text-[#58697A] mb-2">
              Browse by country
            </h2>
            <div className="flex flex-wrap gap-1.5 items-center">
              {topCountries.map(([country, count]) => (
                <Link
                  key={country}
                  href={`/jobs/country/${toSlug(country)}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-white border border-[#D8E0E6] text-[12px] text-[#0F1F2A] hover:border-[#1B4F8F] hover:text-[#1B4F8F] transition-colors"
                >
                  <span>{country}</span>
                  <span className="font-mono text-[10px] text-[#58697A]">{count}</span>
                </Link>
              ))}
            </div>

            {restCountries.length > 0 && (
              <details className="mt-2 group">
                <summary className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1B4F8F] hover:underline cursor-pointer select-none list-none">
                  <span>All countries</span>
                  <span className="font-mono text-[10px] text-[#58697A]">
                    (+{restCountries.length})
                  </span>
                </summary>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {restCountries.map(([country, count]) => (
                    <Link
                      key={country}
                      href={`/jobs/country/${toSlug(country)}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-white border border-[#D8E0E6] text-[12px] text-[#0F1F2A] hover:border-[#1B4F8F] hover:text-[#1B4F8F] transition-colors"
                    >
                      <span>{country}</span>
                      <span className="font-mono text-[10px] text-[#58697A]">{count}</span>
                    </Link>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
