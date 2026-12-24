import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/Header'
import { NewsletterSignup } from '@/components/NewsletterSignup'
import { Analytics } from '@/components/Analytics'
import { siteConfig } from '@/config/site'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.name} | Cybersecurity Jobs`,
    template: `%s | ${siteConfig.name}`,
  },
  description:
    'A cybersecurity job board listing roles from company career pages. Filter by country, role type, level and salary.',
  metadataBase: new URL(siteConfig.url),
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-48x48.png', type: 'image/png', sizes: '48x48' },
      { url: '/favicon-96x96.png', type: 'image/png', sizes: '96x96' },
      { url: '/icon-192x192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' },
    ],
  },
  openGraph: {
    type: 'website',
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: `${siteConfig.name} | Cybersecurity Jobs`,
    description: 'A cybersecurity job board listing roles from company career pages.',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${siteConfig.name} | Cybersecurity Jobs`,
    description: 'A cybersecurity job board listing roles from company career pages.',
  },
  robots: { index: true, follow: true },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#F3F6F8] font-sans text-[#0F1F2A] antialiased min-h-screen flex flex-col">
        <Analytics />
        {/* Header */}
        <Header />

        {/* Page content */}
        <main className="flex-1 pt-16">{children}</main>

        {/* Footer */}
        <footer className="bg-white border-t border-[#D8E0E6] py-6 mt-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col gap-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#D8E0E6]">
              <div>
                <p className="text-[13px] font-semibold text-[#0F1F2A]">
                  Weekly Cybersecurity Digest
                </p>
                <p className="text-[12px] text-[#58697A]">
                  Get new verified security roles in your inbox every week.
                </p>
              </div>
              <NewsletterSignup variant="compact" />
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="font-mono text-[12px] text-[#58697A] text-center sm:text-left">
                Checked daily. Direct apply links. Salaries shown only when the employer publishes them.{' '}
                <Link href="/remove" className="underline hover:text-[#0F1F2A]">
                  Want a company removed?
                </Link>
              </p>
              <div className="flex items-center gap-4 text-[12px] text-[#58697A] font-mono">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0B7A4B]" />
                  Feed: Operational
                </span>
                <span>·</span>
                <Link href="/privacy" className="hover:text-[#0F1F2A]">Privacy</Link>
                <span>·</span>
                <Link href="/terms" className="hover:text-[#0F1F2A]">Terms</Link>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  )
}
