'use client'

import React, { useId, useState } from 'react'
import {
  KIT_FORM_ACTION,
  HONEYPOT_FIELD_NAME,
  submitNewsletterForm,
} from '@/lib/newsletter'

interface NewsletterSignupProps {
  variant?: 'hero' | 'compact'
}

export function NewsletterSignup({ variant = 'hero' }: NewsletterSignupProps) {
  const inputId = useId()
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    const form = e.currentTarget
    setSubmitting(true)
    const outcome = await submitNewsletterForm(form)
    setSubmitting(false)
    if (outcome === 'submitted') {
      setSubmitted(true)
    }
  }

  const isCompact = variant === 'compact'

  return (
    <div className={isCompact ? 'w-full max-w-md' : 'mt-4 w-full max-w-xl'}>
      <div aria-live="polite">
        {submitted ? (
          <p
            className={`font-medium text-[#0B7A4B] bg-[#EBF7F0] border border-[#BCE3CC] rounded-[6px] px-3.5 py-2.5 ${
              isCompact ? 'text-[12px]' : 'text-[13px]'
            }`}
          >
            Thanks, check your inbox to confirm.
          </p>
        ) : (
          <form
            method="post"
            action={KIT_FORM_ACTION}
            target="_blank"
            onSubmit={handleSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <label htmlFor={inputId} className="sr-only">
              Email address
            </label>
            <input
              id={inputId}
              name="email_address"
              type="email"
              required
              placeholder="you@domain.com"
              className={`min-h-[44px] flex-1 bg-white border border-[#D8E0E6] rounded-[6px] px-3 text-[#0F1F2A] placeholder:text-[#58697A]/70 focus:outline-none focus:ring-2 focus:ring-[#1B4F8F] focus:border-[#1B4F8F] ${
                isCompact ? 'text-[13px]' : 'text-[14px]'
              }`}
            />
            {/* Hidden honeypot field to deter automated submissions */}
            <input
              type="text"
              name={HONEYPOT_FIELD_NAME}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
            />
            <button
              type="submit"
              disabled={submitting}
              data-umami-event="newsletter_signup"
              className={`min-h-[44px] bg-[#1B4F8F] text-white font-medium rounded-[6px] px-4 hover:bg-[#153e70] transition-colors whitespace-nowrap disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4F8F] ${
                isCompact ? 'text-[13px]' : 'text-[14px]'
              }`}
            >
              Get the weekly digest
            </button>
          </form>
        )}
      </div>
      {!submitted && (
        <p className={`text-[#58697A] mt-1.5 ${isCompact ? 'text-[11px]' : 'text-[12px]'}`}>
          New cybersecurity roles every week. Unsubscribe anytime.
        </p>
      )}
    </div>
  )
}
