import React from 'react'
import Link from 'next/link'
import { siteConfig } from '@/config/site'

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12 text-[#0F1F2A]">
      <Link href="/" className="text-[13px] text-[#1B4F8F] hover:underline font-mono">
        ← Back to jobs
      </Link>
      <h1 className="text-[32px] font-bold tracking-tight mt-3 mb-2">Privacy Policy</h1>
      <p className="text-[13px] font-mono text-[#58697A] mb-8">Last updated: November 1, 2026</p>

      <div className="prose prose-slate max-w-none text-[15px] leading-relaxed space-y-6">
        <section>
          <h2 className="text-[20px] font-semibold text-[#0F1F2A] mb-2">1. The Principle</h2>
          <p className="text-[#58697A]">
            Secruit is designed to respect the privacy of candidates and employers. We do not track your personal identity, sell candidate resumes to third parties, or run invasive ad retargeting pixels.
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-semibold text-[#0F1F2A] mb-2">2. Information We Collect</h2>
          <p className="text-[#58697A]">
            <strong>Public Job Postings:</strong> We fetch job listings made publicly available by employers via Greenhouse, Lever, and Ashby APIs. We do not scrape behind authentication walls.
          </p>
          <p className="text-[#58697A] mt-2">
            <strong>Apply-Click Logging:</strong> When you follow an &ldquo;Apply&rdquo; or job title link through <code>/go/</code>, we record the event type (<code>apply_click</code>), job ID, timestamp, approximate country (from hosting headers such as <code>x-vercel-ip-country</code> or <code>cf-ipcountry</code>), whether the request came from our site (<code>Referer</code> host check), browser fetch metadata (<code>Sec-Fetch-User</code> and <code>Sec-Fetch-Site</code>), a coarse browser/bot category, whether a short-lived client-side verification token was present, and the first 200 characters of your <code>User-Agent</code> header (stored for bot filtering and diagnostics). Requests identified as <code>HEAD</code>, prefetch/prerender, or cross-origin/no-cors requests without a referrer are skipped. We do not store IP addresses, names, or email addresses with apply clicks.
          </p>
          <p className="text-[#58697A] mt-2">
            <strong>Weekly Digest Emails:</strong> Email addresses submitted to our newsletter are used only to send the weekly digest, with an unsubscribe link included in every email.
          </p>
          <p className="text-[#58697A] mt-2">
            <strong>Site Analytics:</strong> We use Umami, a privacy-focused analytics service that does not use cookies, to count visits and see which pages and campaigns bring them. It does not collect names or email addresses.
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-semibold text-[#0F1F2A] mb-2">3. Direct ATS Redirection</h2>
          <p className="text-[#58697A]">
            Candidates never submit resumes or personal information through Secruit. All applications occur directly on the employer's official Applicant Tracking System (ATS). Your relationship for the hiring process remains strictly between you and the employer.
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-semibold text-[#0F1F2A] mb-2">4. Removal & Inquiries</h2>
          <p className="text-[#58697A]">
            Any company may request to be permanently removed from Secruit at any time via our{' '}
            <Link href="/remove" className="text-[#1B4F8F] underline">
              removal form
            </Link>{' '}
            or by emailing <code>{siteConfig.emails.privacy}</code>.
          </p>
        </section>
      </div>
    </div>
  )
}
