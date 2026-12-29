# MindOS "Dusk" redesign: design spec

Status: direction approved by the user from the mockup (`dusk.html`); this written spec awaits review.
Supersedes `2026-09-29-calm-minimal-redesign-design.md` (the "warm paper" look, judged too plain).

## Goal
Make MindOS look minimal but premium, in the spirit of Apple Health/Fitness and Oura/Calm: atmospheric, rich colour used for data, big confident numbers, rounded widgets with real depth. Every current page and feature stays. Guest and signed-in modes share one design.

## Decisions made by the user
1. **Direction: "Dusk".** Atmospheric sky behind the top of each page, Fitness-style rings, glassy widgets, one colour per kind of data. Chosen over a lively/illustrated look, a monochrome "instrument" look and a Linear/Raycast look.
2. **Theme follows the time of day automatically.** No manual light/dark setting.
3. **Hard days soften the app.** When today's check-in says the day is heavy, colours, copy and suggestions get gentler.

## Time of day (replaces the theme setting)
The phase comes from the device's local hour and is re-checked every minute.

| Phase | Hours | Mode | Sky (top → bottom) |
|---|---|---|---|
| Morning | 05:00–11:59 | light | `#BFD8F0` → `#F3E1D2` → page |
| Afternoon | 12:00–16:59 | light | `#A9CBEB` → `#E4EEF7` → page |
| Evening | 17:00–20:59 | dark | `#2B2350` → `#7A4A6E` → `#E08A5F` → page (the mockup) |
| Night | 21:00–04:59 | dark | `#0B0F24` → `#1C2142` → `#2E2A4F` → page |

- A small inline script in `<head>` sets `data-phase` and the `dark` class before first paint (no flash, no hydration mismatch). `next-themes` and the Settings "Theme" row are removed.
- Light phases use the light tokens, dark phases the dark tokens below. The sky is a fixed-height band at the top of the page that fades into the page background, with a soft "sun" glow and a faint film grain (opacity ≤ 0.08).
- The phase change between minutes is a 0.8 s cross-fade of the sky only.

## Hard day
- **Trigger:** today's check-in has mood ≤ 3 **or** stress ≥ 8. No check-in = ordinary day.
- **Effects:**
  - The sky turns cooler and dimmer, and the sun glow drops to 15%.
  - Data colours switch to their desaturated set.
  - A "Go gently today" note appears on Today.
  - The main action becomes "Focus for 10 minutes", which opens Focus with `?autostart=1&minutes=10`. The timer accepts a `minutes` override from 1 to 120 for that one session.
  - Up next shows only the single top task.
  - The focus ring hides its goal, showing minutes only.
- **Scope:** the same `data-day="hard"` attribute on `<html>` applies across all pages for the rest of that day.

## Tokens

### Surfaces and text
| Token | Dark | Light |
|---|---|---|
| `--page` | `#07080D` | `#F4F6FA` |
| `--panel` (glass) | `rgba(255,255,255,.045)` | `rgba(255,255,255,.72)` |
| `--panel-raised` | `#15161C` (opaque overlays) | `#FFFFFF` |
| `--edge` | `rgba(255,255,255,.08)` | `rgba(20,22,28,.08)` |
| `--text` | `#F4F3F1` | `#14161C` |
| `--text-2` | 66% of text | `#4A4F5C` |
| `--text-3` | 66% of text | `#59606E` |

Panels: radius 24 px (inner controls 12–14 px, pills 999 px), backdrop blur 24 px, 1 px inner edge plus a 1 px top highlight. No drop shadows on panels except the hero rings and the focus play button.

### Data colours (each means one thing everywhere)
| Meaning | Dark | Light | Hard day (dark) | Hard day (light) |
|---|---|---|---|---|
| Load | `#FF6B5B` | `#D9473A` | `#E88A7E` | `#B5675D` |
| Focus | `#3FD0FF` | `#0A8FC4` | `#7FC3DB` | `#47869E` |
| Calm (inverse stress) | `#9BEA6A` | `#3A8F2E` | `#A9CF8C` | `#668959` |
| Sleep | `#8C83FF` | `#5B50D6` | `#9A94E0` | `#837ABB` |
| Mood | `#FFC54D` | `#B07A00` | `#DDBB78` | `#9B7D40` |

Data colours are for marks (rings, bars, lines, dots). The one-word load state and priority labels use separate semantic text variants for contrast. Body text and summary figures remain neutral.

| Text token | Light (ordinary and hard) | Dark |
|---|---|---|
| `--load-text` | `#A52E25` | `color-mix(in srgb, var(--load) 70%, white 30%)` |
| `--focus-text` | `#066B94` | current focus mark |
| `--calm-text` | `#2B6C23` | current calm mark |
| `--sleep-text` | `#5146BF` | current sleep mark |
| `--mood-text` | `#805900` | current mood mark |

Meaningful chart ticks/help text use `--text-2`. Light-mode values must reach at least 3:1 against the panel; text-on-glass must reach 4.5:1, so panel opacity is raised wherever the sky shows through and fails the check.

### Type
- **One family: Inter Tight**, bundled locally in `app/fonts/` with its OFL licence. It replaces Inter and Newsreader. Tabular figures are on everywhere.
- **Scale:**
  - display numbers: 112 px weight 300 (load), 88 px weight 300 (timer)
  - page title: 44 px weight 500, tracking −0.03em
  - widget figures: 40 px weight 500
  - body: 15 px
  - small: 13 px
- No all-caps labels.

### Motion
- **One page-load moment:** the rings and the timer arc draw in over 1.2 s. Hover changes colour only, with no lift.
- **Sky:** the 0.8 s cross-fade only.
- **Reduced motion:** everything is off under `prefers-reduced-motion`.

## Layout
- **Desktop (≥ 960 px):** a 76 px icon rail on the left with the logo, six destinations and the account avatar. Each icon has an `aria-label` and a hover/focus tooltip. Content is max 1160 px wide, centred, with 40 px side padding.
- **Phone:** a bottom tab bar with the same six icons and 44 px+ targets, content padding 18 px, and every grid collapsing to one column.
- **Sign out** moves into Settings and the avatar menu.

## Pages

### Today (`app/(dashboard)/page.tsx`)
- **Hero, on the sky:**
  - date line, greeting
  - load score (112 px) with its one-word state in the load colour ("Light", "Steady", "Heavy", following the existing thresholds) and the plain-language explanation from `computeLoadScore`
  - two actions: Start a focus session (solid) and Write in journal (glass)
- **Right of the hero: three concentric rings** with their values underneath:
  - Focus: today's focus minutes ÷ 120-minute goal
  - Calm: (10 − stress) ÷ 10
  - Sleep: hours ÷ 8
- **Before today's check-in:** the hero shows the check-in itself (the existing one-question-at-a-time flow, restyled) instead of the score.
- **Widget grid (12 columns):**
  - Cognitive load, 7 days: area chart, today marked (8 cols)
  - Focus: minutes today and a play button (4 cols)
  - Check-in: mood, energy and stress bars, with an Edit action (5 cols)
  - Sleep, 7 days: bars (4 cols)
  - Streak: consecutive check-in days (3 cols)
  - Up next (12 cols)

### Focus
- **Timer panel:** session type pills, a 360 px gradient ring (focus → sleep colours) with a soft glow, and the time at 88 px. Running behaviour is unchanged.
- **Next to the timer:** the session rating, using the shared `ScalePicker` restyled as rounded chips. The selected difficulty takes the load colour and the selected focus rating takes the focus colour.
- **Below:** Recent sessions as a glass list.

### Other pages
- **Tasks:** the list sits in one glass panel, with round checkboxes and a priority pill (High uses the load colour, Medium the mood colour, Low neutral). Filters are pills, and the New task dialog becomes a glass sheet.
- **Journal:** two glass panes (entries and editor). The mood field uses the mood colour.
- **Insights:** the existing charts are restyled with the data colours (soft area fills, faint gridlines, no legend boxes). The summary numbers become widgets.
- **Settings:** glass sections. The Theme row is removed, and a short line explains that the look follows the time of day.
- **Login, sign-up, forgot and reset password:** a centred glass card on the current phase's sky.

## Data needed (new reads; no schema changes)
- **Signed-in:**
  - the last 7 days of `computed_daily_metrics` (load chart, focus minutes)
  - the last 7 days of `daily_checkins` (sleep chart)
  - check-in dates going back far enough to count the streak, capped at 60 days
- **Guest:** the same values derived from `lib/dataStore.ts` (`computeGuestLoad` per day, check-ins).
- **New pure helpers in `lib/`, unit-tested:**
  - `getSkyPhase(hour)`
  - `isHardDay(checkin)`
  - `checkinStreak(dates, today)`
  - `ringFractions({ focusMinutes, stress, sleepHours })`

## Accessibility
- Contrast as above, checked in all four phases.
- Rings and charts have text equivalents (values are always shown, and charts have `role="img"` plus a label).
- Every icon-only control has a label.
- Visible 2 px focus outline.
- Keyboard behaviour of the check-in and rating pickers is unchanged.

## Not changing
- The scoring formula, the data model, routes and feature set.
- Guest/signed-in behaviour, and the earlier fixes (aligned columns, night greeting, abandoned-session cleanup).
- No ⌘K palette and no new features beyond the widgets listed.

## Verification
- `npm test` (including the new helper tests), `npx tsc --noEmit`, `npm run lint` and `npm run build` all pass.
- Browser screenshots of every page in all 4 phases × ordinary/hard day, at desktop and phone widths. The phase and hard day are forced with a fake clock and fixture data.
- Keyboard pass on the rail, the check-in, the timer and the rating.
- An independent review before commit.
