import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import Script from 'next/script'
import { Toaster } from '@/components/ui/sonner'
import { SITE_URL } from '@/lib/site'
import './globals.css'

const sourceSerif4 = localFont({
  src: './fonts/source-serif-4-latin-var.woff2',
  variable: '--font-serif',
  display: 'swap',
  weight: '400 600',
  fallback: ['Georgia', 'Times New Roman', 'serif'],
  adjustFontFallback: 'Times New Roman',
})

const inter = localFont({
  src: './fonts/inter-latin-var.woff2',
  variable: '--font-sans',
  display: 'swap',
  weight: '400 600',
  fallback: ['system-ui', 'Arial', 'sans-serif'],
  adjustFontFallback: 'Arial',
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'FileTrace | Investment File Review',
    template: '%s | FileTrace',
  },
  description:
    'FileTrace by Thistle Consulting: client records and AI-assisted extraction of key data points from investment advice files.',
  applicationName: 'FileTrace',
  icons: { icon: '/brand/filetrace-icon.svg' },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#300338',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" className="bg-background">
      <head>
        <Script async src="https://www.googletagmanager.com/gtm.js?id=GTM-PV8WJRMW" strategy="afterInteractive" />
        <Script id="google-tag" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
        </Script>
      </head>
      <body className={`${sourceSerif4.variable} ${inter.variable} font-sans antialiased`}>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        {children}
        <Toaster />
      </body>
    </html>
  )
}
