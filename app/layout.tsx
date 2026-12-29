import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import "./globals.css"
import { Toaster } from "@/components/ui/sonner"
import { TimezoneSync } from "@/components/timezone-sync"
import { PhaseSync } from "@/components/shell/phase-sync"
import { ServiceWorkerRegistration } from "@/components/pwa/sw-register"
import { PHASE_SCRIPT } from "@/lib/phase-script"

const interTight = localFont({
  src: "./fonts/inter-tight-latin-variable.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter-tight",
  display: "swap",
  adjustFontFallback: "Arial",
})

export const metadata: Metadata = {
  title: "MindOS",
  description: "Mental Health & Focus Tracker",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MindOS",
  },
  icons: {
    icon: "/icon-192x192.png",
    apple: "/apple-touch-icon.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#5B50D6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The head script sets data-phase and .dark before React hydrates, so they differ from the server HTML on purpose
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PHASE_SCRIPT }} />
      </head>
      <body className={`${interTight.variable} font-sans`}>
        {children}
        <Toaster />
        <TimezoneSync />
        <PhaseSync />
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}
