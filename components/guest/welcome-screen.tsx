"use client"

import { Button } from "@/components/ui/button"
import { enterDemoMode, startPersonalMode } from "@/lib/dataStore"

export function WelcomeScreen() {
  return (
    <section aria-labelledby="welcome-heading" className="grid min-h-[70vh] place-items-center py-8">
      <div className="panel w-full max-w-lg p-7 sm:p-10">
        <p className="section-label">MindOS</p>
        <h1 id="welcome-heading" className="mt-3 text-[34px] leading-[1.08] sm:text-[42px]">
          Welcome to MindOS
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Track daily check-ins, journal thoughts, focus sessions and cognitive load in your browser.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button type="button" size="lg" onClick={enterDemoMode}>
            Explore with sample data
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={startPersonalMode}>
            Start fresh
          </Button>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          Sample data stays separate from your personal entries.
        </p>
      </div>
    </section>
  )
}
