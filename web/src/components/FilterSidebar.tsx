'use client'

import React from 'react'
import { FilterState, ALL_CATEGORIES, ALL_LEVELS, ALL_WORK_MODES } from '@/lib/types'

interface FilterSidebarProps {
  filters: FilterState
  counts?: Record<string, number>
  onChange: (updated: Partial<FilterState>) => void
  onReset: () => void
}

export function FilterSidebar({ filters, counts = {}, onChange, onReset }: FilterSidebarProps) {
  const toggleArrayItem = <T extends string>(list: T[], item: T): T[] => {
    return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
  }

  const hasActiveFilters =
    filters.q !== '' ||
    filters.country !== 'Anywhere' ||
    !filters.includeRemote ||
    filters.category.length > 0 ||
    filters.level.length > 0 ||
    filters.workMode.length > 0 ||
    filters.posted !== '' ||
    filters.salaryOnly

  const remoteOpenCount = counts['remote_open'] ?? 0
  const remoteOpenDisabled = remoteOpenCount === 0 && !filters.includeRemote

  const salaryCount = counts['salary_disclosed'] ?? 0
  const salaryDisabled = salaryCount === 0 && !filters.salaryOnly

  return (
    <aside className="bg-white border border-[#D8E0E6] rounded-[6px] p-4 text-[13px] select-none shadow-sm">
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#D8E0E6]">
        <span className="font-mono text-[11px] uppercase font-bold text-[#58697A] tracking-wider">
          Filters
        </span>
        {hasActiveFilters && (
          <button
            onClick={onReset}
            className="text-[12px] text-[#1B4F8F] hover:underline font-medium"
          >
            Clear all
          </button>
        )}
      </div>

      {/* REMOTE */}
      <div className="mb-5 pb-5 border-b border-[#D8E0E6]">
        <div className="font-mono uppercase text-[11px] font-semibold tracking-wider text-[#58697A] mb-3">
          Remote
        </div>
        <label
          className={`flex items-start gap-2.5 group ${
            remoteOpenDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            checked={filters.includeRemote}
            disabled={remoteOpenDisabled}
            onChange={(e) => onChange({ includeRemote: e.target.checked })}
            className="mt-0.5 rounded-[3px] border-[#D8E0E6] text-[#1B4F8F] focus:ring-0 accent-[#1B4F8F] disabled:cursor-not-allowed cursor-pointer"
          />
          <span
            className={`text-[#0F1F2A] text-[13px] leading-snug flex-1 ${
              remoteOpenDisabled ? '' : 'group-hover:text-[#1B4F8F]'
            }`}
          >
            Include remote roles open to my location
          </span>
          <span className="font-mono text-[11px] text-[#58697A] ml-1">
            {remoteOpenCount}
          </span>
        </label>
      </div>

      {/* WORK MODE */}
      <div className="mb-5 pb-5 border-b border-[#D8E0E6]">
        <div className="font-mono uppercase text-[11px] font-semibold tracking-wider text-[#58697A] mb-3">
          Work Mode
        </div>
        <div className="space-y-2">
          {ALL_WORK_MODES.map((mode) => {
            const checked = filters.workMode.includes(mode)
            const count = counts[`mode_${mode}`] ?? 0
            const disabled = count === 0 && !checked
            return (
              <label
                key={mode}
                className={`flex items-center justify-between group ${
                  disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() =>
                      onChange({ workMode: toggleArrayItem(filters.workMode, mode) })
                    }
                    className="rounded-[3px] border-[#D8E0E6] accent-[#1B4F8F] disabled:cursor-not-allowed"
                  />
                  <span
                    className={`text-[#0F1F2A] ${disabled ? '' : 'group-hover:text-[#1B4F8F]'}`}
                  >
                    {mode}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-[#58697A]">{count}</span>
              </label>
            )
          })}
        </div>
      </div>

      {/* ROLE TYPE */}
      <div className="mb-5 pb-5 border-b border-[#D8E0E6]">
        <div className="font-mono uppercase text-[11px] font-semibold tracking-wider text-[#58697A] mb-3">
          Role Type
        </div>
        <div className="space-y-2">
          {ALL_CATEGORIES.map((cat) => {
            const checked = filters.category.includes(cat)
            const count = counts[`cat_${cat}`] ?? 0
            const disabled = count === 0 && !checked
            return (
              <label
                key={cat}
                className={`flex items-center justify-between group ${
                  disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() =>
                      onChange({ category: toggleArrayItem(filters.category, cat) })
                    }
                    className="rounded-[3px] border-[#D8E0E6] accent-[#1B4F8F] disabled:cursor-not-allowed"
                  />
                  <span
                    className={`text-[#0F1F2A] leading-tight text-[12.5px] ${
                      disabled ? '' : 'group-hover:text-[#1B4F8F]'
                    }`}
                  >
                    {cat}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-[#58697A] shrink-0 ml-1">
                  {count}
                </span>
              </label>
            )
          })}
        </div>
      </div>

      {/* LEVEL */}
      <div className="mb-5 pb-5 border-b border-[#D8E0E6]">
        <div className="font-mono uppercase text-[11px] font-semibold tracking-wider text-[#58697A] mb-3">
          Level
        </div>
        <div className="space-y-2">
          {ALL_LEVELS.map((lvl) => {
            const checked = filters.level.includes(lvl)
            const count = counts[`lvl_${lvl}`] ?? 0
            const disabled = count === 0 && !checked
            return (
              <label
                key={lvl}
                className={`flex items-center justify-between group ${
                  disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onChange({ level: toggleArrayItem(filters.level, lvl) })}
                    className="rounded-[3px] border-[#D8E0E6] accent-[#1B4F8F] disabled:cursor-not-allowed"
                  />
                  <span
                    className={`text-[#0F1F2A] leading-tight text-[12.5px] ${
                      disabled ? '' : 'group-hover:text-[#1B4F8F]'
                    }`}
                  >
                    {lvl}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-[#58697A] shrink-0 ml-1">
                  {count}
                </span>
              </label>
            )
          })}
        </div>
      </div>

      {/* POSTED */}
      <div className="mb-5 pb-5 border-b border-[#D8E0E6]">
        <div className="font-mono uppercase text-[11px] font-semibold tracking-wider text-[#58697A] mb-3">
          Posted
        </div>
        <div className="space-y-2">
          {[
            { label: 'Past 24 hours', value: '1d' as const, count: counts['posted_1d'] ?? 0 },
            { label: 'Past 3 days', value: '3d' as const, count: counts['posted_3d'] ?? 0 },
            { label: 'Past week', value: '7d' as const, count: counts['posted_7d'] ?? 0 },
            { label: 'Past month', value: '30d' as const, count: counts['posted_30d'] ?? 0 },
            { label: 'All time', value: '' as const, count: counts['posted_'] ?? counts['total'] ?? 0 },
          ].map((item) => {
            const checked = filters.posted === item.value
            const disabled = item.count === 0 && !checked && item.value !== ''
            return (
              <label
                key={item.value || 'all'}
                className={`flex items-center justify-between group ${
                  disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="posted"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onChange({ posted: item.value })}
                    className="border-[#D8E0E6] accent-[#1B4F8F] disabled:cursor-not-allowed"
                  />
                  <span
                    className={`text-[#0F1F2A] ${disabled ? '' : 'group-hover:text-[#1B4F8F]'}`}
                  >
                    {item.label}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-[#58697A]">{item.count}</span>
              </label>
            )
          })}
        </div>
      </div>

      {/* SALARY */}
      <div>
        <div className="font-mono uppercase text-[11px] font-semibold tracking-wider text-[#58697A] mb-3">
          Salary
        </div>
        <label
          className={`flex items-center justify-between group ${
            salaryDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.salaryOnly}
              disabled={salaryDisabled}
              onChange={(e) => onChange({ salaryOnly: e.target.checked })}
              className="rounded-[3px] border-[#D8E0E6] accent-[#1B4F8F] disabled:cursor-not-allowed"
            />
            <span
              className={`text-[#0F1F2A] ${salaryDisabled ? '' : 'group-hover:text-[#1B4F8F]'}`}
            >
              Salary shown only
            </span>
          </span>
          <span className="font-mono text-[11px] text-[#58697A]">{salaryCount}</span>
        </label>
      </div>
    </aside>
  )
}
