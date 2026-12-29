# Dusk Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle every MindOS page in the approved "Dusk" design. The theme follows the time of day, hard days soften the app, and Today gains rings and data widgets.

**Architecture:**
- **Pure helpers in `lib/day-state.ts`** decide the sky phase, hard-day state, streak, ring fractions and the 7-day series. They are unit-tested.
- **Theming:**
  - An inline `<head>` script sets `data-phase` and the `dark` class before first paint.
  - `PhaseSync` keeps the phase current every minute.
  - `DayModeSync` sets `data-day="hard"` from today's check-in.
- **Styling:** the existing shadcn tokens are remapped to Dusk values and new tokens are added (`--panel`, data colours), so most components restyle through tokens. Today, Focus, the navigation and the auth pages get new markup.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4 (`@theme inline` in `app/globals.css`), shadcn/ui, lucide-react, Recharts, Supabase, Vitest, date-fns.

**Spec:** `docs/superpowers/specs/2026-10-02-dusk-redesign-design.md`

## Global Constraints

- **Phases:** morning 05:00–11:59, afternoon 12:00–16:59, evening 17:00–20:59, night 21:00–04:59, all in the device's local hour. Morning and afternoon are light; evening and night are dark.
- **No manual theme setting.** `next-themes` and the Settings "Theme" row are removed.
- **Hard day:** today's check-in has mood ≤ 3 or stress ≥ 8. No check-in means an ordinary day.
- **Focus goal:** 120 minutes. The streak looks back at most 60 days.
- **Font:** Inter Tight only, bundled in `app/fonts/` with `INTER-TIGHT-OFL.txt`. Tabular figures on.
- **Type:** no all-caps labels.
- **Contrast:** body text ≥ 4.5:1 and data marks ≥ 3:1, in all four phases.
- **Motion:** rings and the timer arc draw in once over 1.2 s, and the sky cross-fades over 0.8 s. Both are off under `prefers-reduced-motion`.
- **Not changing:** scoring, schema, routes and features. Earlier fixes stay: aligned columns, the night greeting and the abandoned-session cleanup.
- **Commits:** none until the user asks. When committing, use no `Co-Authored-By` lines (user rule).

## Review Focus

1. **A phase boundary passing while the page is open,** such as leaving it open from 16:59 to 17:00. The sky and the light/dark mode must switch within a minute with no reload. Pinned by the `getSkyPhase` boundary tests (Task 1) and the PhaseSync check in Task 2.
2. **A partial or missing check-in** (null stress or sleep, or no check-in at all). The rings show an empty track and "—", and it is not a hard day. Pinned by the `ringFractions` and `isHardDay` null tests (Task 1).
3. **Streak edge cases:** today not checked in yet, duplicate dates, unsorted dates, gaps. Pinned by the `checkinStreak` tests (Task 1).
4. **Days with no data in the 7-day charts** must show a gap, not a 0 load. Pinned by the `buildWeek` test (Task 1). The chart skips null points (Task 6).
5. **A bad `minutes` value in the URL** (`0`, `500`, `abc`, missing) must fall back to the normal duration and never break the timer. Pinned by the `parseMinutesOverride` tests (Task 1), used in Task 7.

---

## File structure

| File | Responsibility |
|---|---|
| `lib/day-state.ts` (new) | Pure helpers: phases, hard day, load word, streak, rings, week series, minutes override |
| `__tests__/day-state.test.ts` (new) | Tests for the above |
| `lib/phase-script.ts` (new) | Builds the inline `<head>` script string from the phase bounds |
| `components/shell/phase-sync.tsx` (new) | Client: re-applies the phase every minute |
| `components/shell/day-mode-sync.tsx` (new) | Client: sets `data-day` from today's check-in (guest or server) |
| `components/shell/sky.tsx` (new) | The sky band (gradient, sun glow, grain) |
| `components/shell/nav.tsx` (new) | Desktop icon rail and phone tab bar, with the account menu |
| `components/dashboard/sidebar.tsx`, `header.tsx`, `components/theme-provider.tsx` | Deleted |
| `app/layout.tsx` | Font, head script, PhaseSync; no ThemeProvider |
| `app/(dashboard)/layout.tsx` | Sky, nav and DayModeSync around pages |
| `app/globals.css` | Dusk tokens (light/dark/hard), `.panel`, `.sky-*`, restyled utilities |
| `components/ui/*.tsx` | Button, input, textarea, select, dialog, sheet, popover, checkbox, tabs and scale-picker in glass/pill style |
| `components/today/*.tsx` (new) | `rings.tsx`, `load-chart.tsx`, `sleep-bars.tsx`, `widget.tsx` |
| `components/dashboard/dashboard-view.tsx` | Today composition (hero, rings, widgets) |
| `app/(dashboard)/page.tsx` | Extra reads: 7-day metrics and check-ins |
| `components/focus/dial.tsx` (new) | Ring timer readout |
| `components/focus/timer.tsx`, `app/(dashboard)/focus/page.tsx` | Dial, `minutes` override |
| `components/tasks/tasks-view.tsx`, `components/journal/journal-view.tsx`, `components/insights/insights-view.tsx`, `components/settings/settings-view.tsx` | Restyle |
| `app/login`, `signup`, `forgot-password`, `reset-password` pages | Glass card on the sky |

---

### Task 1: Pure day-state helpers

**Files:**
- Create: `lib/day-state.ts`
- Test: `__tests__/day-state.test.ts`

**Interfaces:**
- Produces:
  - `type SkyPhase = "morning" | "afternoon" | "evening" | "night"`
  - `PHASE_STARTS: { morning: 5; afternoon: 12; evening: 17; night: 21 }`
  - `getSkyPhase(hour: number): SkyPhase`
  - `isDarkPhase(p: SkyPhase): boolean`
  - `isHardDay(c: { mood?: number | null; stress?: number | null } | null | undefined): boolean`
  - `loadWord(score: number): "Light" | "Steady" | "Heavy"`
  - `checkinStreak(dates: string[], today: string, maxDays = 60): number`
  - `FOCUS_GOAL_MINUTES = 120`
  - `ringFractions(i: { focusMinutes: number; stress?: number | null; sleepHours?: number | null }): { focus: number; calm: number | null; sleep: number | null }`
  - `lastNDates(today: string, n: number): string[]` (oldest first)
  - `type WeekPoint = { date: string; load: number | null; sleep: number | null }`
  - `buildWeek(today: string, load: Record<string, number>, sleep: Record<string, number>): WeekPoint[]`
  - `parseMinutesOverride(raw: string | undefined): number | null`

- [ ] **Step 1: Write the failing tests**

```ts
// __tests__/day-state.test.ts
import { describe, expect, it } from "vitest"
import {
  buildWeek, checkinStreak, getSkyPhase, isDarkPhase, isHardDay, lastNDates,
  loadWord, parseMinutesOverride, ringFractions,
} from "@/lib/day-state"

describe("getSkyPhase", () => {
  it.each([
    [0, "night"], [4, "night"], [5, "morning"], [11, "morning"], [12, "afternoon"],
    [16, "afternoon"], [17, "evening"], [20, "evening"], [21, "night"], [23, "night"],
  ])("hour %i is %s", (hour, phase) => expect(getSkyPhase(hour)).toBe(phase))
  it("only evening and night are dark", () => {
    expect(isDarkPhase("morning")).toBe(false)
    expect(isDarkPhase("afternoon")).toBe(false)
    expect(isDarkPhase("evening")).toBe(true)
    expect(isDarkPhase("night")).toBe(true)
  })
})

describe("isHardDay", () => {
  it("is false without a check-in", () => {
    expect(isHardDay(null)).toBe(false)
    expect(isHardDay(undefined)).toBe(false)
  })
  it("is false when values are missing", () => expect(isHardDay({ mood: null, stress: null })).toBe(false))
  it("triggers on low mood or high stress, inclusive", () => {
    expect(isHardDay({ mood: 3, stress: 2 })).toBe(true)
    expect(isHardDay({ mood: 8, stress: 8 })).toBe(true)
    expect(isHardDay({ mood: 4, stress: 7 })).toBe(false)
  })
})

describe("loadWord", () => {
  it("uses the existing 30/60 thresholds", () => {
    expect(loadWord(30)).toBe("Light")
    expect(loadWord(31)).toBe("Steady")
    expect(loadWord(60)).toBe("Steady")
    expect(loadWord(61)).toBe("Heavy")
  })
})

describe("checkinStreak", () => {
  it("counts back from today when today is checked in", () => {
    expect(checkinStreak(["2026-10-02", "2026-10-01", "2026-09-30"], "2026-10-02")).toBe(3)
  })
  it("counts back from yesterday when today is not checked in yet", () => {
    expect(checkinStreak(["2026-10-01", "2026-09-30"], "2026-10-02")).toBe(2)
  })
  it("stops at a gap and ignores duplicates and order", () => {
    expect(checkinStreak(["2026-09-28", "2026-10-02", "2026-10-01", "2026-10-01"], "2026-10-02")).toBe(2)
  })
  it("is 0 when neither today nor yesterday is checked in", () => {
    expect(checkinStreak(["2026-09-29"], "2026-10-02")).toBe(0)
  })
  it("is capped", () => {
    const dates = lastNDates("2026-10-02", 90)
    expect(checkinStreak(dates, "2026-10-02", 60)).toBe(60)
  })
})

describe("ringFractions", () => {
  it("scales against the goal, 10 and 8 hours", () => {
    expect(ringFractions({ focusMinutes: 60, stress: 6, sleepHours: 7 })).toEqual({ focus: 0.5, calm: 0.4, sleep: 0.875 })
  })
  it("caps at 1 and passes missing values through as null", () => {
    expect(ringFractions({ focusMinutes: 300, stress: null, sleepHours: 12 })).toEqual({ focus: 1, calm: null, sleep: 1 })
    expect(ringFractions({ focusMinutes: 0 })).toEqual({ focus: 0, calm: null, sleep: null })
  })
})

describe("lastNDates and buildWeek", () => {
  it("lists the last n days oldest first, across a month boundary", () => {
    expect(lastNDates("2026-10-02", 3)).toEqual(["2026-09-30", "2026-10-01", "2026-10-02"])
  })
  it("leaves days without data as null, not 0", () => {
    const week = buildWeek("2026-10-02", { "2026-10-02": 36, "2026-09-30": 0 }, { "2026-10-01": 6.5 })
    expect(week).toHaveLength(7)
    expect(week[6]).toEqual({ date: "2026-10-02", load: 36, sleep: null })
    expect(week[5]).toEqual({ date: "2026-10-01", load: null, sleep: 6.5 })
    expect(week[4]).toEqual({ date: "2026-09-30", load: 0, sleep: null })
    expect(week[0].load).toBeNull()
  })
})

describe("parseMinutesOverride", () => {
  it("accepts whole minutes from 1 to 120", () => {
    expect(parseMinutesOverride("10")).toBe(10)
    expect(parseMinutesOverride("120")).toBe(120)
  })
  it.each([undefined, "", "0", "121", "500", "abc", "10.5", "-3"])("rejects %s", raw => {
    expect(parseMinutesOverride(raw)).toBeNull()
  })
})
```

- [ ] **Step 2: Run the tests to check they fail**

Run: `npx vitest run __tests__/day-state.test.ts`
Expected: FAIL with "Failed to resolve import "@/lib/day-state"".

- [ ] **Step 3: Implement**

```ts
// lib/day-state.ts
// Pure helpers behind the Dusk design: which sky to show, whether today is a hard day, and the
// numbers for Today's rings and 7-day charts. No I/O, so the server, the client and tests share them.
import { format, parseISO, subDays } from "date-fns"

export type SkyPhase = "morning" | "afternoon" | "evening" | "night"

// Local hour each phase starts at. Morning and afternoon are light, evening and night dark.
export const PHASE_STARTS = { morning: 5, afternoon: 12, evening: 17, night: 21 } as const

export function getSkyPhase(hour: number): SkyPhase {
  if (hour >= PHASE_STARTS.night || hour < PHASE_STARTS.morning) return "night"
  if (hour >= PHASE_STARTS.evening) return "evening"
  if (hour >= PHASE_STARTS.afternoon) return "afternoon"
  return "morning"
}

export function isDarkPhase(phase: SkyPhase) {
  return phase === "evening" || phase === "night"
}

// A heavy day per today's check-in: low mood or high stress. No check-in is an ordinary day.
export function isHardDay(c: { mood?: number | null; stress?: number | null } | null | undefined) {
  if (!c) return false
  return (c.mood != null && c.mood <= 3) || (c.stress != null && c.stress >= 8)
}

export function loadWord(score: number): "Light" | "Steady" | "Heavy" {
  if (score <= 30) return "Light"
  if (score <= 60) return "Steady"
  return "Heavy"
}

export function lastNDates(today: string, n: number): string[] {
  const end = parseISO(today)
  return Array.from({ length: n }, (_, i) => format(subDays(end, n - 1 - i), "yyyy-MM-dd"))
}

// Consecutive check-in days, counted back from today (or from yesterday while today is still open).
export function checkinStreak(dates: string[], today: string, maxDays = 60) {
  const have = new Set(dates)
  const end = parseISO(today)
  const start = have.has(today) ? 0 : 1
  let streak = 0
  for (let i = start; i < start + maxDays; i++) {
    if (!have.has(format(subDays(end, i), "yyyy-MM-dd"))) break
    streak++
  }
  return streak
}

export const FOCUS_GOAL_MINUTES = 120
const SLEEP_GOAL_HOURS = 8

const cap = (n: number) => Math.min(Math.max(n, 0), 1)

// Each ring as 0–1. Calm and sleep are null without a check-in, so the ring shows an empty track.
export function ringFractions(i: { focusMinutes: number; stress?: number | null; sleepHours?: number | null }) {
  return {
    focus: cap(i.focusMinutes / FOCUS_GOAL_MINUTES),
    calm: i.stress == null ? null : cap((10 - i.stress) / 10),
    sleep: i.sleepHours == null ? null : cap(i.sleepHours / SLEEP_GOAL_HOURS),
  }
}

export type WeekPoint = { date: string; load: number | null; sleep: number | null }

// The last 7 days, oldest first. A day with no data stays null so charts show a gap instead of a 0.
export function buildWeek(today: string, load: Record<string, number>, sleep: Record<string, number>): WeekPoint[] {
  return lastNDates(today, 7).map(date => ({
    date,
    load: date in load ? load[date] : null,
    sleep: date in sleep ? sleep[date] : null,
  }))
}

// `?minutes=` on the Focus page: whole minutes 1–120, anything else means "use the normal duration".
export function parseMinutesOverride(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null
  const n = Number(raw)
  return n >= 1 && n <= 120 ? n : null
}
```

- [ ] **Step 4: Run the tests to check they pass**

Run: `npx vitest run __tests__/day-state.test.ts`
Expected: PASS, all tests.

---

### Task 2: Theme engine, tokens and font

**Files:**
- Create: `lib/phase-script.ts`, `components/shell/phase-sync.tsx`, `app/fonts/inter-tight-latin-variable.woff2`, `app/fonts/INTER-TIGHT-OFL.txt`
- Modify: `app/layout.tsx`, `app/globals.css`, `app/fonts/README.md`, `components/settings/settings-view.tsx` (remove the Theme row and `useTheme`)
- Delete: `components/theme-provider.tsx`, then `npm uninstall next-themes`
- Delete: the old Inter and Newsreader `.woff2` files and their OFL files, once nothing imports them

**Interfaces:**
- Consumes: `PHASE_STARTS`, `getSkyPhase` and `isDarkPhase` from Task 1.
- Produces:
  - `<html data-phase="morning|afternoon|evening|night" class="dark?">`
  - CSS tokens `--page --panel --panel-raised --edge --text --text-2 --text-3 --load --focus --calm --sleep --mood --sky-1 --sky-2 --sky-3 --sun`
  - utility classes `.panel`, `.panel-raised`, `.glass-field`
  - Tailwind colours `bg-panel text-load text-focus text-calm text-sleep text-mood`

- [ ] **Step 1: Download the font and licence**

```bash
curl -sL -o app/fonts/inter-tight-latin-variable.woff2 "https://cdn.jsdelivr.net/fontsource/fonts/inter-tight:vf@latest/latin-wght-normal.woff2"
curl -sL -o app/fonts/INTER-TIGHT-OFL.txt "https://raw.githubusercontent.com/google/fonts/main/ofl/intertight/OFL.txt"
```

- [ ] **Step 2: Head script and sync**

```ts
// lib/phase-script.ts
// Runs in <head> before first paint so the right sky and light/dark mode show without a flash.
// Built from PHASE_STARTS so it can't drift from getSkyPhase.
import { PHASE_STARTS as P } from "@/lib/day-state"

export const PHASE_SCRIPT = `(function(){try{var h=new Date().getHours();var p=h>=${P.night}||h<${P.morning}?"night":h>=${P.evening}?"evening":h>=${P.afternoon}?"afternoon":"morning";var d=document.documentElement;d.dataset.phase=p;d.classList.toggle("dark",p==="evening"||p==="night")}catch(e){}})()`
```

```tsx
// components/shell/phase-sync.tsx
"use client"

import { useEffect } from "react"
import { getSkyPhase, isDarkPhase } from "@/lib/day-state"

// Keeps the sky in step with the clock while a page stays open (e.g. 16:59 → 17:00 turns dark).
export function PhaseSync() {
  useEffect(() => {
    const apply = () => {
      const phase = getSkyPhase(new Date().getHours())
      const root = document.documentElement
      if (root.dataset.phase !== phase) root.dataset.phase = phase
      root.classList.toggle("dark", isDarkPhase(phase))
    }
    apply()
    const id = setInterval(apply, 60_000)
    return () => clearInterval(id)
  }, [])
  return null
}
```

- [ ] **Step 3: Root layout**

Replace `app/layout.tsx` with:

```tsx
import type { Metadata } from "next"
import localFont from "next/font/local"
import "./globals.css"
import { Toaster } from "@/components/ui/sonner"
import { TimezoneSync } from "@/components/timezone-sync"
import { PhaseSync } from "@/components/shell/phase-sync"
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
      </body>
    </html>
  )
}
```

Also check `components/ui/sonner.tsx`. If it calls `useTheme` from `next-themes`, replace that call with reading `document.documentElement.classList.contains("dark")` in a `useSyncExternalStore` that subscribes to a `MutationObserver` on `class`. Otherwise pass `theme="system"`.

- [ ] **Step 4: Tokens**

In `app/globals.css`, replace the `:root` and `.dark` blocks and the `@layer base` / `@layer utilities` blocks with the following. Keep the `@import` lines and the `@theme inline` block. In `@theme inline`:
- change `--font-sans` to `var(--font-inter-tight), ui-sans-serif, system-ui, sans-serif`
- delete `--font-serif` and `--color-clay`
- add these lines:

```css
  --color-page: var(--page);
  --color-panel: var(--panel);
  --color-panel-raised: var(--panel-raised);
  --color-edge: var(--edge);
  --color-load: var(--load);
  --color-focus: var(--focus);
  --color-calm: var(--calm);
  --color-sleep: var(--sleep);
  --color-mood: var(--mood);
```

```css
/* Dusk. Light tokens are used in the morning and afternoon, dark in the evening and at night
   (html[data-phase] + .dark are set by lib/phase-script.ts). Contrast targets: text 4.5:1, data marks 3:1. */
:root {
  --radius: 0.875rem;
  --page: #F4F6FA;
  --panel: rgba(255, 255, 255, 0.72);
  --panel-raised: #FFFFFF;
  --edge: rgba(20, 22, 28, 0.08);
  --text: #14161C;
  --text-2: #4A4F5C;
  --text-3: #6E7380;
  --load: #D9473A; --focus: #0A8FC4; --calm: #3A8F2E; --sleep: #5B50D6; --mood: #B07A00;
  --sky-1: #BFD8F0; --sky-2: #DCE6F2; --sky-3: #F3E1D2; --sun: rgba(255, 220, 180, 0.55);

  --background: var(--page);
  --foreground: var(--text);
  --card: var(--panel); --card-foreground: var(--text);
  --popover: var(--panel-raised); --popover-foreground: var(--text);
  --primary: var(--text); --primary-foreground: var(--page);
  --secondary: var(--panel); --secondary-foreground: var(--text);
  --muted: rgba(20, 22, 28, 0.06); --muted-foreground: var(--text-2);
  --accent: rgba(20, 22, 28, 0.06); --accent-foreground: var(--text);
  --destructive: #C2362B; --destructive-foreground: #FFFFFF;
  --border: var(--edge); --input: rgba(20, 22, 28, 0.18); --ring: var(--focus);
  --chart-1: var(--load); --chart-2: var(--calm); --chart-3: var(--mood); --chart-4: var(--sleep); --chart-5: var(--focus);
  --sidebar: var(--page); --sidebar-foreground: var(--text); --sidebar-primary: var(--text); --sidebar-primary-foreground: var(--page);
  --sidebar-accent: var(--muted); --sidebar-accent-foreground: var(--text); --sidebar-border: var(--edge); --sidebar-ring: var(--ring);
}
html[data-phase="afternoon"] { --sky-1: #A9CBEB; --sky-2: #C9DDF0; --sky-3: #E4EEF7; --sun: rgba(255, 245, 220, 0.6); }

.dark {
  --page: #07080D;
  --panel: rgba(255, 255, 255, 0.045);
  --panel-raised: #15161C;
  --edge: rgba(255, 255, 255, 0.08);
  --text: #F4F3F1;
  --text-2: rgba(244, 243, 241, 0.66);
  --text-3: rgba(244, 243, 241, 0.42);
  --load: #FF6B5B; --focus: #3FD0FF; --calm: #9BEA6A; --sleep: #8C83FF; --mood: #FFC54D;
  --muted: rgba(255, 255, 255, 0.07); --accent: rgba(255, 255, 255, 0.07);
  --destructive: #FF7A6E; --destructive-foreground: #170806;
  --input: rgba(255, 255, 255, 0.16);
}
html[data-phase="evening"] { --sky-1: #2B2350; --sky-2: #7A4A6E; --sky-3: #E08A5F; --sun: rgba(255, 214, 170, 0.55); }
html[data-phase="night"] { --sky-1: #0B0F24; --sky-2: #1C2142; --sky-3: #2E2A4F; --sun: rgba(170, 180, 255, 0.25); }

/* Hard day: cooler, dimmer sky and desaturated data colours (spec "Hard day") */
html[data-day="hard"] { --sun: rgba(255, 220, 190, 0.12); --sky-3: #C9D2DE; }
html.dark[data-day="hard"] {
  --load: #E88A7E; --focus: #7FC3DB; --calm: #A9CF8C; --sleep: #9A94E0; --mood: #DDBB78;
  --sky-1: #121A2E; --sky-2: #2C3A5C; --sky-3: #55617E;
}

@layer base {
  * { @apply border-border outline-ring/50; }
  body {
    @apply bg-background text-foreground font-sans antialiased;
    font-feature-settings: "tnum" 1;
  }
  h1 { @apply font-medium tracking-[-0.03em]; }
  h2, h3 { @apply font-semibold tracking-[-0.01em]; }
}

@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes ringIn { from { stroke-dashoffset: var(--ring-full); } }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}

@layer utilities {
  .animate-fade-in-up { animation: fadeIn 0.2s ease-out both; }
  .animate-ring-in { animation: ringIn 1.2s cubic-bezier(0.2, 0.8, 0.2, 1) both; }

  /* Small caption above a value or section: sentence case, never all caps */
  .section-label { font-size: 0.8125rem; line-height: 1.25rem; color: var(--text-2); font-weight: 500; }

  /* Glass widget: the one surface style for cards, lists and sheets */
  .panel {
    background: var(--panel);
    border-radius: 1.5rem;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), inset 0 0 0 1px var(--edge);
    backdrop-filter: blur(24px);
  }
  .panel-raised {
    background: var(--panel-raised);
    border-radius: 1.5rem;
    box-shadow: inset 0 0 0 1px var(--edge), 0 30px 80px -30px rgba(0, 0, 0, 0.45);
  }
  /* Text fields on glass (replaces the old underline field) */
  .glass-field, .field-line {
    background: var(--muted);
    border: 0;
    border-radius: 0.875rem;
    box-shadow: inset 0 0 0 1px var(--edge);
  }
}
```

- [ ] **Step 5: Remove the theme setting**

In `components/settings/settings-view.tsx`:
- delete the `useTheme` import
- delete the `const { setTheme } = useTheme()` and `const theme = …` lines
- delete the whole `<Row htmlFor="settings-theme" label="Theme">…</Row>` block
- in its place, inside the same section, add:

```tsx
<p className="text-sm text-muted-foreground">
  The look follows the time of day: light in the morning and afternoon, dusk in the evening, dark at night.
</p>
```

Then delete `components/theme-provider.tsx` and run `npm uninstall next-themes`.

- [ ] **Step 6: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: all pass. (`grep -rn "next-themes\|font-serif\|clay" app components lib` finds nothing except comments.)

Run `npm run build`, then `npx next start -p 3001` and open `/dashboard` with Playwright. Do it twice, with the fake clock at 09:00 and at 18:00 (`page.clock.setFixedTime`). Expected:
- at 09:00, `document.documentElement.dataset.phase === "morning"` and there is no `dark` class
- at 18:00, it is `"evening"` with `dark`
- with no flash of the wrong theme in a screenshot taken right after load

---

### Task 3: Shell (sky, navigation, hard-day sync)

**Files:**
- Create: `components/shell/sky.tsx`, `components/shell/nav.tsx`, `components/shell/day-mode-sync.tsx`
- Modify: `app/(dashboard)/layout.tsx`
- Delete: `components/dashboard/sidebar.tsx`, `components/dashboard/header.tsx`

**Interfaces:**
- Consumes: `isHardDay` (Task 1); `listCheckins` and `subscribe` (`lib/dataStore.ts`); `signOut` (`app/actions/auth`); `updateSettings`; `tryGuestMutation`.
- Produces:
  - `<Sky />`, an absolutely positioned band at the top of `main`
  - `<Nav />`, the desktop rail plus the phone tab bar
  - `<DayModeSync serverCheckin={{ mood, stress } | null} />`, which sets `html[data-day]` to `"hard"` or `"ordinary"`

- [ ] **Step 1: Sky**

```tsx
// components/shell/sky.tsx
// The band of sky behind the top of every page. Colours come from html[data-phase] / [data-day] tokens.
export function Sky({ className = "h-[560px]" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 overflow-hidden ${className}`}>
      <div
        className="absolute inset-0 transition-[background] duration-[800ms]"
        style={{ background: "linear-gradient(180deg, var(--sky-1) 0%, var(--sky-2) 52%, var(--sky-3) 88%, var(--page) 100%)" }}
      />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 55%, var(--page) 100%)" }} />
      <div
        className="absolute left-[62%] top-[340px] size-60 rounded-full blur-md"
        style={{ background: "radial-gradient(circle, var(--sun), transparent 65%)" }}
      />
      <div
        className="absolute inset-0 opacity-[0.08] mix-blend-overlay"
        style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")" }}
      />
    </div>
  )
}
```

- [ ] **Step 2: Day mode sync**

```tsx
// components/shell/day-mode-sync.tsx
"use client"

import { useEffect, useSyncExternalStore } from "react"
import { format } from "date-fns"
import { isHardDay } from "@/lib/day-state"
import { listCheckins, subscribe, type Checkin } from "@/lib/dataStore"

const EMPTY: Checkin[] = []

// Marks <html data-day="hard"> when today's check-in says the day is heavy, so every page softens.
export function DayModeSync({ serverCheckin }: { serverCheckin: { mood?: number | null; stress?: number | null } | null }) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const checkins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY)
  const today = format(new Date(), "yyyy-MM-dd")
  const checkin = guest ? checkins.find(c => c.date === today) ?? null : serverCheckin
  const hard = isHardDay(checkin)

  useEffect(() => {
    document.documentElement.dataset.day = hard ? "hard" : "ordinary"
  }, [hard])
  return null
}
```

- [ ] **Step 3: Navigation**

```tsx
// components/shell/nav.tsx
"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Activity, BookOpen, CircleCheck, LogOut, Settings2, SunMedium, Timer } from "lucide-react"
import { cn } from "@/lib/utils"
import { signOut } from "@/app/actions/auth"
import { updateSettings } from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"

const ITEMS = [
  { href: "/dashboard", label: "Today", icon: SunMedium },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/tasks", label: "Tasks", icon: CircleCheck },
  { href: "/journal", label: "Journal", icon: BookOpen },
  { href: "/insights", label: "Insights", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings2 },
]

const itemClass =
  "group relative grid size-11 place-items-center rounded-[14px] text-[var(--text-3)] transition-colors hover:bg-panel hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"

// Desktop: a 76px icon rail. Phones: the same icons as a bottom tab bar. Every icon has a label.
export function Nav() {
  const pathname = usePathname()
  const router = useRouter()
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/") || (href === "/dashboard" && pathname === "/")

  async function logOut() {
    if (guest) {
      if (!tryGuestMutation(() => updateSettings({ profileName: "guest" })).success) return
      router.push("/")
      return
    }
    await signOut()
  }

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[68px] items-center justify-around border-t border-edge bg-page/70 px-2 backdrop-blur-xl lg:sticky lg:top-0 lg:h-screen lg:w-[76px] lg:flex-col lg:justify-start lg:gap-1.5 lg:border-t-0 lg:border-r lg:py-6"
    >
      <Link href="/dashboard" aria-label="MindOS home" className="mb-6 hidden size-9 place-items-center rounded-xl lg:grid"
        style={{ background: "conic-gradient(from 200deg, var(--focus), var(--sleep), var(--load), var(--mood), var(--focus))" }}>
        <span className="size-[26px] rounded-[9px] bg-page" />
      </Link>
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(href)
        return (
          <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined}
            className={cn(itemClass, active && "bg-panel text-foreground shadow-[inset_0_0_0_1px_var(--edge)]")}>
            <Icon className="size-5" strokeWidth={1.7} aria-hidden="true" />
            <span className="pointer-events-none absolute left-14 hidden whitespace-nowrap rounded-lg bg-panel-raised px-2.5 py-1 text-sm text-foreground opacity-0 shadow-[inset_0_0_0_1px_var(--edge)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 lg:block">
              {label}
            </span>
          </Link>
        )
      })}
      <button type="button" onClick={logOut} aria-label="Log out" className={cn(itemClass, "hidden lg:mt-auto lg:grid")}>
        <LogOut className="size-5" strokeWidth={1.7} aria-hidden="true" />
      </button>
    </nav>
  )
}
```

Phones have no Log out in the tab bar. Task 9 adds a "Log out" button to Settings so it stays reachable.

- [ ] **Step 4: Dashboard layout**

Replace `app/(dashboard)/layout.tsx`:

```tsx
import { Nav } from "@/components/shell/nav"
import { Sky } from "@/components/shell/sky"
import { DayModeSync } from "@/components/shell/day-mode-sync"
import { createClient } from "@/utils/supabase/server"
import { getUserToday } from "@/lib/timezone-server"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Signed-in hard-day state needs today's check-in on every page; guests read it in the browser
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const checkin = user
    ? (await supabase.from("daily_checkins").select("mood, stress").eq("user_id", user.id).eq("date", await getUserToday()).maybeSingle()).data
    : null

  return (
    <div className="relative min-h-screen lg:grid lg:grid-cols-[76px_minmax(0,1fr)]">
      <Nav />
      <main className="relative min-w-0 pb-24 lg:pb-0">
        <Sky />
        {/* One shared column so every page title starts at the same edge */}
        <div className="relative mx-auto max-w-[1160px] px-[18px] py-7 md:px-10 lg:py-11">{children}</div>
      </main>
      <DayModeSync serverCheckin={checkin} />
    </div>
  )
}
```

- [ ] **Step 5: Check**

Run: `npx tsc --noEmit && npm run lint`. Expected: pass.

Build, start, and open every dashboard route at 1440×900 and 390×844. Expected:
- desktop shows the rail, with the active item highlighted
- phone shows the bottom tab bar
- no horizontal overflow
- every tab is reachable by Tab, with a visible focus ring

---

### Task 4: Primitive restyle

**Files:**
- Modify: `components/ui/button.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `dialog.tsx`, `sheet.tsx`, `popover.tsx`, `checkbox.tsx`, `tabs.tsx`, `badge.tsx`, `scale-picker.tsx`

**Interfaces:**
- Produces:
  - Button variants keep their names: `default` is solid (`bg-foreground text-background`, pill); `outline` and `secondary` are glass pills; `ghost` and `link` are unchanged.
  - Sizes: `default h-11 px-5`, `sm h-9 px-4`, `lg h-12 px-6`, `icon size-11`, all `rounded-full`.
  - Inputs use `.glass-field h-11 px-4`.
  - Dialog and sheet content use `.panel-raised`.
  - `ScalePicker` gets a new optional prop `tone?: "load" | "focus" | "mood"` (default `"focus"`) that colours the selected chip.

- [ ] **Step 1: Button**

In `components/ui/button.tsx`, set the cva base to `"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-[15px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] [&_svg]:size-4 [&_svg]:shrink-0"`, with these variants:

```ts
variant: {
  default: "bg-foreground text-background hover:bg-foreground/90",
  destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
  outline: "bg-panel text-foreground shadow-[inset_0_0_0_1px_var(--edge)] backdrop-blur-md hover:bg-muted",
  secondary: "bg-panel text-foreground shadow-[inset_0_0_0_1px_var(--edge)] backdrop-blur-md hover:bg-muted",
  ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
  link: "text-foreground underline-offset-4 underline decoration-[var(--text-3)] hover:decoration-foreground",
},
size: {
  default: "h-11 px-5",
  sm: "h-9 px-4 text-sm",
  lg: "h-12 px-6",
  icon: "size-11",
},
```

- [ ] **Step 2: Fields**

- **Input:** in `input.tsx` and `textarea.tsx`, replace the border/background classes with `glass-field h-11 px-4 text-[15px] placeholder:text-[var(--text-3)] focus-visible:outline-2 focus-visible:outline-[var(--focus)]`. The textarea uses `min-h-32 py-3` instead of `h-11`.
- **Select:** in `select.tsx`, give `SelectTrigger` the same classes. `SelectContent` uses `panel-raised rounded-2xl p-1`, and `SelectItem` uses `rounded-xl`.
- **Overlays:** in `dialog.tsx`, `sheet.tsx` and `popover.tsx`, replace the content container's `bg-background border shadow-lg rounded-*` classes with `panel-raised`. Overlays use `bg-black/50 backdrop-blur-sm`.
- **Checkbox:** in `checkbox.tsx`, use `size-[22px] rounded-full shadow-[inset_0_0_0_2px_var(--input)] data-[state=checked]:bg-calm data-[state=checked]:text-[#0b0c12] data-[state=checked]:shadow-none`.
- **Tabs:** in `tabs.tsx`, `TabsList` is `inline-flex rounded-full bg-panel p-1 shadow-[inset_0_0_0_1px_var(--edge)]`, and `TabsTrigger` is `rounded-full px-4 h-9 text-muted-foreground data-[state=active]:bg-foreground data-[state=active]:text-background`.
- **Badge:** in `badge.tsx`, use `rounded-full px-2.5 py-0.5 text-xs font-semibold`.

- [ ] **Step 3: ScalePicker chips**

In `components/ui/scale-picker.tsx`, add the `tone` prop and replace the button `className`:

```tsx
const TONE = {
  load: "bg-load text-[#170806] shadow-[0_6px_18px_color-mix(in_srgb,var(--load)_40%,transparent)]",
  focus: "bg-focus text-[#04131a] shadow-[0_6px_18px_color-mix(in_srgb,var(--focus)_40%,transparent)]",
  mood: "bg-mood text-[#1a1203] shadow-[0_6px_18px_color-mix(in_srgb,var(--mood)_40%,transparent)]",
} as const
// …
className={cn(
  "h-11 rounded-xl text-base font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
  selected ? TONE[tone] : "bg-muted text-muted-foreground hover:text-foreground"
)}
```

Keep the grid `grid-cols-5 gap-1.5 sm:grid-cols-10` and the keyboard handling exactly as they are.

- [ ] **Step 4: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`. Expected: pass.

Screenshot Tasks (with the New task dialog open) and Settings in the morning and evening phases. Expected: pill buttons, glass fields, a raised dialog, readable text.

---

### Task 5: Today data

**Files:**
- Modify: `app/(dashboard)/page.tsx`, `components/dashboard/dashboard-view.tsx` (props only in this task)

**Interfaces:**
- Consumes: `buildWeek`, `checkinStreak` and `lastNDates` (Task 1).
- Produces: new `DashboardView` props:
  - `week: WeekPoint[]`
  - `streak: number`
  - `focusMinutesToday: number`

  Guests compute the same values inside the view from `listCheckins()` and `listSessions()` with `computeGuestLoad` and `completedFocusSessionsOn`.

- [ ] **Step 1: Server reads**

In `app/(dashboard)/page.tsx`, after `const today = await getUserToday()`, add:

```ts
const since = lastNDates(today, 60)[0]
const weekStart = lastNDates(today, 7)[0]

const { data: recentCheckins } = user
  ? await supabase.from("daily_checkins").select("date, sleep_hours").eq("user_id", user.id).gte("date", since).lte("date", today)
  : { data: [] as { date: string; sleep_hours: number | null }[] }

const { data: weekMetrics } = user
  ? await supabase.from("computed_daily_metrics").select("date, load_score, total_focus_minutes").eq("user_id", user.id).gte("date", weekStart).lte("date", today)
  : { data: [] as { date: string; load_score: number | null; total_focus_minutes: number | null }[] }

const loadByDate = Object.fromEntries((weekMetrics ?? []).filter(m => m.load_score != null).map(m => [m.date, m.load_score as number]))
const sleepByDate = Object.fromEntries((recentCheckins ?? []).filter(c => c.sleep_hours != null).map(c => [c.date, Number(c.sleep_hours)]))
const week = buildWeek(today, loadByDate, sleepByDate)
const streak = checkinStreak((recentCheckins ?? []).map(c => c.date), today)
const focusMinutesToday = (weekMetrics ?? []).find(m => m.date === today)?.total_focus_minutes ?? 0
```

Pass `week={week} streak={streak} focusMinutesToday={focusMinutesToday}` to `DashboardView`, and import the helpers from `@/lib/day-state`.

- [ ] **Step 2: Guest values in the view**

In `dashboard-view.tsx`, add the props to `DashboardViewProps`. After `guestToday` is computed, add:

```ts
const guestWeek = guest
  ? buildWeek(
      today,
      Object.fromEntries(lastNDates(today, 7).flatMap(d => {
        const c = guestCheckins.find(x => x.date === d)
        const hasData = !!c || completedFocusSessionsOn(d, guestSessions).length > 0
        return hasData ? [[d, computeGuestLoad(d, c, guestSessions).load]] : []
      })),
      Object.fromEntries(guestCheckins.map(c => [c.date, c.sleepHours])),
    )
  : week
const shownStreak = guest ? checkinStreak(guestCheckins.map(c => c.date), today) : streak
const shownFocus = guest
  ? completedFocusSessionsOn(today, guestSessions).reduce((sum, s) => sum + (s.durationMinutes || 0), 0)
  : focusMinutesToday
```

- [ ] **Step 3: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`. Expected: pass. (The view doesn't render these values until Task 6; lint may flag them as unused, so render a temporary `data-` attribute or do Task 6 straight after.)

---

### Task 6: Today view

**Files:**
- Create: `components/today/rings.tsx`, `components/today/load-chart.tsx`, `components/today/sleep-bars.tsx`, `components/today/widget.tsx`
- Modify: `components/dashboard/dashboard-view.tsx`, `components/dashboard/checkin-card.tsx` (classes only), `components/dashboard/task-list.tsx` (classes only)

**Interfaces:**
- Consumes:
  - `ringFractions`, `loadWord`, `isHardDay` and `FOCUS_GOAL_MINUTES` (Task 1)
  - `week`, `shownStreak` and `shownFocus` (Task 5)
  - `.panel` and the data colour tokens (Task 2)
- Produces:
  - `<Rings focus calm sleep labels />`
  - `<LoadChart week />`
  - `<SleepBars week />`
  - `<Widget title dot className>`

- [ ] **Step 1: Widget shell**

```tsx
// components/today/widget.tsx
import { cn } from "@/lib/utils"

// One glass widget with a coloured dot naming the kind of data it shows.
export function Widget({ title, dot, sub, className, children }: {
  title: string; dot: string; sub?: string; className?: string; children: React.ReactNode
}) {
  return (
    <section aria-label={title} className={cn("panel px-6 py-5", className)}>
      <h2 className="flex items-center gap-2 text-[15px]">
        <span aria-hidden="true" className="size-2 rounded-full" style={{ background: `var(${dot})` }} />
        {title}
      </h2>
      {sub && <p className="mt-0.5 text-[13px] text-[var(--text-3)]">{sub}</p>}
      {children}
    </section>
  )
}
```

- [ ] **Step 2: Rings**

```tsx
// components/today/rings.tsx
// Fitness-style rings: focus (outer), calm, sleep (inner). Values are always shown as text below.
const RINGS = [
  { key: "focus", r: 86, color: "--focus", label: "Focus" },
  { key: "calm", r: 66, color: "--calm", label: "Calm" },
  { key: "sleep", r: 46, color: "--sleep", label: "Sleep" },
] as const

export function Rings({ values, labels }: {
  values: { focus: number; calm: number | null; sleep: number | null }
  labels: { focus: string; calm: string; sleep: string }
}) {
  return (
    <figure className="grid justify-items-center gap-4">
      <svg viewBox="0 0 200 200" className="size-60 drop-shadow-[0_20px_40px_rgba(0,0,0,0.3)] sm:size-[300px]" role="img"
        aria-label={`Focus ${labels.focus}, calm ${labels.calm}, sleep ${labels.sleep}`}>
        {RINGS.map(({ key, r, color }) => {
          const full = 2 * Math.PI * r
          const value = values[key] ?? 0
          return (
            <g key={key} transform="rotate(-90 100 100)">
              <circle cx="100" cy="100" r={r} fill="none" strokeWidth="16" style={{ stroke: `var(${color})`, opacity: 0.18 }} />
              {value > 0 && (
                <circle cx="100" cy="100" r={r} fill="none" strokeWidth="16" strokeLinecap="round"
                  className="animate-ring-in"
                  style={{ stroke: `var(${color})`, strokeDasharray: full, strokeDashoffset: full * (1 - value), ["--ring-full" as string]: full }} />
              )}
            </g>
          )
        })}
      </svg>
      <figcaption className="flex gap-6 text-[13px] text-muted-foreground">
        {RINGS.map(({ key, color, label }) => (
          <div key={key}>
            <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full" style={{ background: `var(${color})` }} />
            {label}
            <b className="block text-[17px] font-semibold text-foreground">{labels[key]}</b>
          </div>
        ))}
      </figcaption>
    </figure>
  )
}
```

- [ ] **Step 3: Load chart and sleep bars**

```tsx
// components/today/load-chart.tsx
import { format, parseISO } from "date-fns"
import type { WeekPoint } from "@/lib/day-state"

// 7-day load as an area line. Days without data are skipped (a gap), never drawn as 0.
export function LoadChart({ week }: { week: WeekPoint[] }) {
  const pts = week.flatMap((p, i) => (p.load == null ? [] : [[(i / 6) * 100, 100 - p.load] as const]))
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ")
  const last = week[6].load != null ? pts[pts.length - 1] : null
  const label = week.map(p => `${format(parseISO(p.date), "EEE")} ${p.load ?? "no data"}`).join(", ")
  return (
    <div>
      <div className="relative mt-4 h-[150px]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible" role="img" aria-label={`Load, last 7 days: ${label}`}>
          <defs>
            <linearGradient id="load-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--load)" stopOpacity="0.45" />
              <stop offset="1" stopColor="var(--load)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[25, 50, 75].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--edge)" vectorEffect="non-scaling-stroke" />)}
          {pts.length > 1 && <path d={`${line} L${pts[pts.length - 1][0]},100 L${pts[0][0]},100 Z`} fill="url(#load-fill)" />}
          {pts.length > 1 && <path d={line} fill="none" stroke="var(--load)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        </svg>
        {last && (
          <span aria-hidden="true" className="absolute size-3.5 rounded-full bg-load"
            style={{ left: `calc(${last[0]}% - 7px)`, top: `calc(${last[1]}% - 7px)`, boxShadow: "0 0 0 4px var(--page), 0 0 20px var(--load)" }} />
        )}
      </div>
      <div className="mt-2 grid grid-cols-7 text-xs text-[var(--text-3)]" aria-hidden="true">
        {week.map((p, i) => (
          <span key={p.date} className={i === 0 ? "text-left" : i === 6 ? "text-right font-semibold text-foreground" : "text-center"}>
            {i === 6 ? "Today" : format(parseISO(p.date), "EEE")}
          </span>
        ))}
      </div>
    </div>
  )
}
```

```tsx
// components/today/sleep-bars.tsx
import type { WeekPoint } from "@/lib/day-state"

export function SleepBars({ week }: { week: WeekPoint[] }) {
  return (
    <div className="mt-4 grid h-24 grid-cols-7 items-end gap-2" role="img"
      aria-label={`Sleep, last 7 days: ${week.map(p => (p.sleep == null ? "no data" : `${p.sleep} hours`)).join(", ")}`}>
      {week.map((p, i) => (
        <span key={p.date} className="rounded-md"
          style={{
            height: p.sleep == null ? "4px" : `${Math.min(p.sleep / 9, 1) * 100}%`,
            background: i === 6 ? "var(--sleep)" : "color-mix(in srgb, var(--sleep) 35%, transparent)",
            boxShadow: i === 6 ? "0 0 24px color-mix(in srgb, var(--sleep) 50%, transparent)" : undefined,
          }} />
      ))}
    </div>
  )
}
```

- [ ] **Step 4: Compose Today**

Replace the returned JSX of `DashboardView` with the layout below. Keep every existing data line above it, and keep `getGreeting`. Delete the old `loadWord` in favour of the one from `lib/day-state`.

```tsx
const hard = isHardDay(todayCheckin)
const rings = ringFractions({ focusMinutes: shownFocus, stress: todayCheckin?.stress, sleepHours: todayCheckin?.sleep_hours })
const upNext = (guest ? mappedGuestTasks : tasks).slice(0, hard ? 1 : 5)
const focusHref = hard ? "/focus?autostart=1&minutes=10" : "/focus"

return (
  <div className="animate-fade-in-up">
    <section aria-labelledby="hello" className="grid min-h-[380px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div>
        <p className="text-[15px] text-muted-foreground">{format(new Date(), "EEEE, d MMMM")}</p>
        <h1 id="hello" className="mt-1.5 text-[34px] leading-[1.05] sm:text-[44px]">{getGreeting()}, {name}</h1>

        {todayCheckin ? (
          <>
            <div className="mt-11 flex items-end gap-5">
              <span className="text-[88px] font-light leading-[0.78] tracking-[-0.06em] sm:text-[112px]">
                {loadScore ?? "—"}<span className="sr-only"> out of 100</span>
              </span>
              <div className="pb-1">
                {loadScore != null && <b className="block text-[22px] font-semibold text-load">{loadWord(loadScore)}</b>}
                <span className="text-muted-foreground">cognitive load today</span>
              </div>
            </div>
            {hard ? (
              <div className="panel mt-6 max-w-[520px] rounded-[18px] px-4 py-3.5">
                <b className="block font-semibold">Go gently today</b>
                <span className="text-muted-foreground">Your check-in says today is heavy. Everything here is trimmed to one small step.</span>
              </div>
            ) : (
              loadExplanation && <p className="mt-6 max-w-[460px] text-base text-muted-foreground">{loadExplanation}</p>
            )}
          </>
        ) : (
          <div className="panel mt-8 max-w-xl p-6"><CheckinCard current={null} onSaved={setJustSaved} /></div>
        )}

        <div className="mt-7 flex flex-wrap gap-2.5">
          <Button asChild size="lg"><Link href={focusHref}><Play aria-hidden="true" />{hard ? "Focus for 10 minutes" : "Start a focus session"}</Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/journal?new=1"><PenLine aria-hidden="true" />Write in journal</Link></Button>
        </div>
      </div>

      <Rings
        values={rings}
        labels={{
          focus: `${shownFocus} min`,
          calm: todayCheckin?.stress == null ? "—" : `${10 - todayCheckin.stress} of 10`,
          sleep: todayCheckin?.sleep_hours == null ? "—" : `${todayCheckin.sleep_hours} h`,
        }}
      />
    </section>

    <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Widget title="Cognitive load" sub="Last 7 days" dot="--load" className="lg:col-span-8"><LoadChart week={guestWeek} /></Widget>
      <Widget title="Focus" dot="--focus" sub={hard ? "No goal today" : `${shownFocus} of ${FOCUS_GOAL_MINUTES} minutes today`}
        className="lg:col-span-4 [background:radial-gradient(120%_120%_at_100%_0%,color-mix(in_srgb,var(--focus)_26%,transparent),transparent_60%),var(--panel)]">
        <div className="mt-3 flex items-center justify-between gap-4">
          <p className="text-[40px] font-medium leading-none tracking-[-0.04em]">{shownFocus}<small className="ml-1 text-base text-muted-foreground">min</small></p>
          <Link href={focusHref} aria-label={hard ? "Focus for 10 minutes" : "Start a focus session"}
            className="grid size-16 place-items-center rounded-full bg-focus text-[#04131a] shadow-[0_10px_30px_color-mix(in_srgb,var(--focus)_45%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
            <Play className="ml-0.5 size-6 fill-current" aria-hidden="true" />
          </Link>
        </div>
      </Widget>
      {todayCheckin && (
        <Widget title="Check-in" dot="--mood" className="lg:col-span-5">
          <CheckinCard current={todayCheckin} onSaved={setJustSaved} />
        </Widget>
      )}
      <Widget title="Sleep" sub="Hours per night" dot="--sleep" className={todayCheckin ? "lg:col-span-4" : "lg:col-span-6"}>
        <p className="mt-3 text-[40px] font-medium leading-none tracking-[-0.04em]">{todayCheckin?.sleep_hours ?? "—"}<small className="ml-1 text-base text-muted-foreground">h last night</small></p>
        <SleepBars week={guestWeek} />
      </Widget>
      <Widget title="Streak" sub="Daily check-ins" dot="--calm" className={todayCheckin ? "lg:col-span-3" : "lg:col-span-6"}>
        <p className="mt-3 text-[40px] font-medium leading-none tracking-[-0.04em]">{shownStreak}<small className="ml-1 text-base text-muted-foreground">{shownStreak === 1 ? "day" : "days"}</small></p>
      </Widget>
      <Widget title="Up next" dot="--load" className="lg:col-span-12">
        <div className="mt-2"><TaskList tasks={upNext} /></div>
      </Widget>
    </div>
  </div>
)
```

Imports to add:
- `Button` from `@/components/ui/button`
- `Play` and `PenLine` from `lucide-react`
- `Rings`, `LoadChart`, `SleepBars` and `Widget`
- `isHardDay`, `ringFractions`, `loadWord`, `FOCUS_GOAL_MINUTES`, `buildWeek`, `lastNDates` and `checkinStreak` from `@/lib/day-state`

`CheckinCard` restyle (classes only):
- its summary line becomes a list of three rows (Mood, Energy, Stress), each with an 8px bar coloured `--mood`, `--calm` or `--load`
- section labels use `.section-label`
- the step progress uses `bg-foreground` / `bg-muted` instead of `bg-clay`

`TaskList` restyle: rows become `flex items-center gap-3.5 rounded-[14px] px-3.5 py-3 -mx-3.5 hover:bg-panel`, with the round checkbox from Task 4. A High priority row gets `<span className="rounded-full bg-[color-mix(in_srgb,var(--load)_18%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-load">High</span>`.

- [ ] **Step 5: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`. Expected: pass.

In guest mode, screenshot `/dashboard` in four states:
1. no check-in (the check-in sits in the hero; the rings show "—")
2. after an ordinary check-in
3. after a hard check-in (mood 2), which should show the "Go gently today" note, "Focus for 10 minutes" and only one task
4. at 390px

Check each state in both the morning and evening phases.

---

### Task 7: Focus page

**Files:**
- Create: `components/focus/dial.tsx`
- Modify: `components/focus/timer.tsx`, `app/(dashboard)/focus/page.tsx`, `components/focus/session-rating.tsx`, `components/focus/focus-history.tsx` (classes only)

**Interfaces:**
- Consumes: `parseMinutesOverride` (Task 1); `ScalePicker` `tone` (Task 4).
- Produces:
  - `<Dial percent time caption label />`
  - a `FocusTimer` prop `minutesOverride?: number | null`

- [ ] **Step 1: Dial**

```tsx
// components/focus/dial.tsx
// The timer as a glowing ring. role="timer" (not a live region), so the time isn't announced every second.
export function Dial({ percent, time, caption, label }: { percent: number; time: string; caption: string; label: string }) {
  const full = 2 * Math.PI * 88
  return (
    <div className="relative mx-auto mt-7 aspect-square w-full max-w-[360px]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="dial" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--sleep)" />
            <stop offset="1" stopColor="var(--focus)" />
          </linearGradient>
          <filter id="dial-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4" /></filter>
        </defs>
        <circle cx="100" cy="100" r="88" fill="none" stroke="var(--muted)" strokeWidth="10" />
        {percent > 0 && <>
          <circle cx="100" cy="100" r="88" fill="none" stroke="url(#dial)" strokeWidth="10" strokeLinecap="round" strokeDasharray={full} strokeDashoffset={full * (1 - percent / 100)} filter="url(#dial-glow)" opacity="0.7" />
          <circle cx="100" cy="100" r="88" fill="none" stroke="url(#dial)" strokeWidth="10" strokeLinecap="round" strokeDasharray={full} strokeDashoffset={full * (1 - percent / 100)} />
        </>}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div role="timer" aria-label={`${label} time remaining`} className={`font-light leading-none tracking-[-0.05em] ${time.length > 5 ? "text-[56px] sm:text-[72px]" : "text-[68px] sm:text-[88px]"}`}>{time}</div>
          <div className="mt-2.5 text-muted-foreground">{caption}</div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Minutes override**

In `app/(dashboard)/focus/page.tsx`:
- read `minutes` from `searchParams` (type `{ autostart?: string; minutes?: string }`)
- pass `minutesOverride={parseMinutesOverride(minutes)}` to `FocusTimer`
- render the page heading as `<h1 className="text-[34px] sm:text-[44px]">Focus</h1>`

In `timer.tsx`, add `minutesOverride?: number | null` to the props. Change the initial duration to `const baseMinutes = minutesOverride ?? wholeMinutes(settings.pomodoro?.focus, 25)`. The override applies only to the first session; `setType` keeps reading from settings as it does now.

- [ ] **Step 3: Use the dial and the glass layout**

In `timer.tsx`, delete `TimeReadout` and `ProgressLine`, then make these changes:

1. **Outer wrapper:** `<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">`. The left column holds the timer panel; the right column holds the rating and the task/notes fields.
2. **Timer panel:** `<section className="panel grid justify-items-center px-6 py-8">`.
3. **Session type:** the buttons become a pill group, `inline-flex rounded-full bg-panel p-1 shadow-[inset_0_0_0_1px_var(--edge)]`. Each button is `rounded-full px-[18px] py-2 font-medium`, and the selected one is `bg-foreground text-background`.
4. **Readout:** replace the time readout and progress line, in both the running and idle branches, with `<Dial percent={progress} time={time} caption={isRunning ? `${typeLabel} · ${taskTitle ?? "No task"}` : `${Math.round((totalSeconds - timeLeft) / 60)} of ${durationMinutes} minutes`} label={typeLabel} />`.
5. **Middle dot:** the running caption must not use a middle dot. Use `` `${typeLabel}, ${taskTitle ?? "no task"}` ``.
6. **Buttons:** Start/Resume/Pause use `<Button size="lg">`, and Reset / Note a distraction use `<Button size="lg" variant="outline">`.
7. **Running state:** keep the existing behaviour where the setup fields hide while the timer runs.

In `session-rating.tsx`, wrap the section in `panel p-6`. Pass `tone="load"` to the difficulty picker and `tone="focus"` to the focus picker.

In `focus-history.tsx`, wrap the list in `panel px-6 py-5`. Rows use `rounded-[14px] px-3.5 py-3 hover:bg-panel`, and the status is a pill.

- [ ] **Step 4: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`. Expected: pass.

In the browser:
- `/focus?autostart=1&minutes=10` starts a 10:00 session
- `/focus?minutes=abc` shows the normal 25:00
- with the fake clock, a session completes, the rating chips colour coral/cyan, and Save works

---

### Task 8: Tasks and Journal

**Files:**
- Modify: `components/tasks/tasks-view.tsx`, `components/journal/journal-view.tsx`

**Interfaces:**
- Consumes: `.panel`, `.section-label`, Button/Input styles (Task 4), data colour tokens.

- [ ] **Step 1: Tasks**

In `tasks-view.tsx`:
- **Heading:** the page heading becomes `<h1 className="text-[34px] sm:text-[44px]">Tasks</h1>`.
- **Filters:** the All/Today/Overdue/Completed buttons become a pill group, `inline-flex rounded-full bg-panel p-1 shadow-[inset_0_0_0_1px_var(--edge)]`. Each is `rounded-full px-4 h-9`, and the selected one is `bg-foreground text-background`. Remove the clay underline span.
- **Search:** the search input uses the default `Input` (glass field), not `field-line`.
- **List:** wrap the task list `<ul>` in `<div className="panel mt-6 px-6 py-3">`. Rows lose `border-b` and use `rounded-[14px] px-3.5 -mx-3.5 hover:bg-panel`.
- **Priority pills:** High is `bg-[color-mix(in_srgb,var(--load)_18%,transparent)] text-load`, Medium is `bg-[color-mix(in_srgb,var(--mood)_18%,transparent)] text-[var(--text)]`, and Low is `bg-muted text-muted-foreground`. Each has `rounded-full px-2.5 py-0.5 text-xs font-semibold`.
- **Dialog:** remove the `field-line … rounded-none px-0` classes added earlier, so the defaults from Task 4 apply. The priority choice uses the same pill group as the filters.

- [ ] **Step 2: Journal**

In `journal-view.tsx`:
- **Heading:** `text-[34px] sm:text-[44px]`.
- **Panes:** the entries column becomes `panel px-5 py-4`, and the editor column becomes `panel p-6`.
- **Entries:** each item is `rounded-[14px] px-3 py-3 hover:bg-panel`, and the selected one is `bg-panel-raised`.
- **Title input:** `glass-field h-12 px-4 text-xl font-medium`.
- **Body textarea:** the default `Textarea` with `min-h-64`.
- **Mood field:** use a `ScalePicker` with `tone="mood"` if the field is already a 1–10 input. Otherwise keep the number input with the default glass `Input`.

- [ ] **Step 3: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`. Expected: pass.

Screenshot `/tasks` (with a task and with the dialog open) and `/journal` (with an entry) in the morning, evening and night phases, at desktop and phone widths.

---

### Task 9: Insights and Settings

**Files:**
- Modify: `components/insights/insights-view.tsx`, `components/settings/settings-view.tsx`

- [ ] **Step 1: Insights**

In `insights-view.tsx`:
- **Heading:** `text-[34px] sm:text-[44px]`.
- **Summary stats:** the three stats (tasks completed, average focus, sleep average) become three widgets in `grid gap-4 sm:grid-cols-3`, each `panel px-6 py-5`, with the figure `text-[40px] font-medium leading-none tracking-[-0.04em]`.
- **Chart sections:** each one (Mood & stress, Sleep, Load, Focus) becomes `panel px-6 py-5`.
- **Series colours:** in the Recharts props, replace the series colours by meaning:
  - mood → `var(--mood)`
  - stress → `var(--load)`, keeping its dashed line
  - sleep → `var(--sleep)`
  - load → `var(--load)`
  - focus minutes → `var(--focus)`
- **Fills:** area/bar fills use the same colour with `fillOpacity={0.3}`.
- **Gridlines and axes:** `CartesianGrid` uses `stroke="var(--edge)"` with `vertical={false}`. Axis ticks use `fill: "var(--text-3)"` and `fontSize: 12`. The tooltip `contentStyle` uses `background: "var(--panel-raised)"`, `border: "1px solid var(--edge)"`, `borderRadius: 14`.
- **Empty state:** the "Not enough data yet" block becomes a `panel p-8` with the two buttons from Task 4.

- [ ] **Step 2: Settings**

In `settings-view.tsx`:
- **Heading:** `text-[34px] sm:text-[44px]`.
- **Sections:** each section (Profile, Focus durations, Data) becomes `panel p-6`, with `space-y-4` between sections.
- **Fields:** `lineField` becomes `"h-11 px-4"`, since the default glass `Input` now handles the look.
- **Log out:** add a Log out button at the end, so phones can still log out (Task 3). It is a `variant="outline"` `Button` that calls `signOut()` (signed-in), or `updateSettings({ profileName: "guest" })` then `router.push("/")` (guest), with the same logic as `Nav.logOut`.

- [ ] **Step 3: Check**

Run: `npx tsc --noEmit && npm run lint && npm test`. Expected: pass.

In guest mode with a week of seeded data (seed through `localStorage` with Playwright), screenshot `/insights` and `/settings` in all four phases.

---

### Task 10: Auth pages

**Files:**
- Modify: `app/login/page.tsx`, `app/signup/page.tsx`, `app/forgot-password/page.tsx`, `app/reset-password/page.tsx`

- [ ] **Step 1: Glass card on the sky**

In each file, wrap the page's form in this layout. The inner form markup, actions and error handling stay unchanged:

```tsx
<main className="relative grid min-h-screen place-items-center px-5 py-12">
  <Sky className="h-full" />
  <div className="panel relative w-full max-w-sm p-8">
    <h1 className="text-[28px]">{/* existing title text */}</h1>
    {/* existing form */}
  </div>
</main>
```

Import `Sky` from `@/components/shell/sky`. Inputs and buttons pick up the Task 4 styles. Links use `text-foreground underline underline-offset-4 decoration-[var(--text-3)]`.

- [ ] **Step 2: Check**

Run: `npx tsc --noEmit && npm run lint`. Expected: pass.

Screenshot `/login` and `/signup` in the morning and night phases at 390px and 1440px.

---

### Task 11: Verification and review

- [ ] **Step 1: Full checks**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: all pass, with test count = 124 + the new `day-state` tests.

- [ ] **Step 2: Screenshot matrix**

With the production build on port 3001 in guest mode and Playwright, for each phase (09:00, 14:00, 18:00, 23:00 via `page.clock.setFixedTime`) and each day type (ordinary check-in, hard check-in with mood 2 and stress 9):
- screenshot `/dashboard`, `/focus`, `/tasks`, `/journal`, `/insights`, `/settings` and `/login` at 1440×900 and 390×844
- check there is no horizontal overflow (`scrollWidth - innerWidth === 0`) and no console errors

Then review the screenshots for contrast. Text on the sky must stay readable in the morning and afternoon. If it doesn't, raise the `--panel` opacity in light mode, or darken `--text-2`.

- [ ] **Step 3: Keyboard pass**

Tab through the rail, the hero buttons, the check-in (arrow keys on the scale) and the timer (Start, Pause, Note a distraction), then rate a session. Each focus ring must be visible, and nothing may trap focus.

- [ ] **Step 4: Independent review**

Dispatch the `reviewer` agent on the uncommitted diff with the spec and this plan. Fix the confirmed findings, then re-run Step 1.

- [ ] **Step 5: Hand back**

Report the results with screenshots to the user. Do not commit until the user asks, and then use no `Co-Authored-By` lines.
