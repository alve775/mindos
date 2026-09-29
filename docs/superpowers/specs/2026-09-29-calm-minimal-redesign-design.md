# MindOS calm, minimal redesign — design spec

Status: approved in conversation (palette, dashboard layout, focus timer chosen by the user via mockups). Written-spec review and a separate plan were skipped at the user's request.

## Goal
Make MindOS look **minimal and calm**. It is used daily, including on hard days, so calm matters more than impressive. All pages and features stay. Light and dark mode both stay. Guest and signed-in views share one design.

## Decisions (made by the user)
1. **Feel: "Warm paper".** Off-white page, soft charcoal text, one muted clay accent, serif headings, hairline borders. No gradients, glass, glow, float, shimmer or lift-on-hover.
2. **Scope: restyle + rethink key screens** (dashboard, focus timer). Other pages are restyled and decluttered, not restructured.
3. **Dashboard: one quiet column.** Greeting, today's load, up next, quiet links to focus and journal. Until today's check-in is done, the check-in is shown large and gentle (one question at a time); afterwards it folds into the column as a single line.
4. **Focus timer: A's look + C's behavior.** Before starting: a big light number, a hairline progress line, session type as plain text with a clay underline, task and note as underlined fields. Once running: the page empties to the time, a small "Focus · task" line, the hairline and a quiet Pause. Setup returns when paused or finished.

## Defaults chosen by the builder (change on request)
- Navigation: slim left **text** sidebar (no icons, small-caps wordmark). Phones: top bar + menu sheet.
- Dark mode: warm charcoal version of the same palette.
- Type: serif for headings (Newsreader via `next/font/google`), Inter for body, light weight (200–300) for big numbers.
- Charts: one clay line for the main series, taupe/sage/dusty blue for others, faint horizontal hairlines only, no legend boxes.
- Motion: only a 200 ms fade-in; disabled under `prefers-reduced-motion`.

## Tokens (all pairs checked for WCAG AA, see below)
| Token | Light | Dark |
|---|---|---|
| background | `#F7F3EC` | `#1B1815` |
| card / raised | `#FBF9F5` | `#221F1B` |
| foreground | `#2B2620` | `#EDE7DC` |
| muted-foreground | `#6F675D` | `#A69D90` |
| border | `#E6DFD3` | `#34302A` |
| muted | `#EFE9DE` | `#2A2622` |
| primary (links, buttons, text accents) | `#9C5A34` | `#D9915F` |
| clay (lines, dots, progress; non-text) | `#B4693F` | `#C9784A` |
| destructive | `#A4432F` | `#E0806B` |

The mockup's muted gray (`#8A8176`) and clay text (`#B4693F`) failed contrast on the paper background, so muted text is `#6F675D` and clay **text** uses `primary`; `clay` is only for non-text marks.

Measured ratios: light text 13.6:1, muted 5.0:1, primary link 4.8:1, button label 5.1:1, destructive 5.6:1, clay mark 3.8:1 (needs 3). Dark: text 14.4, muted 6.6, primary 6.9, destructive 6.3, clay mark 5.3.

Radius: `--radius: 0.375rem`. Cards: 1px hairline border, no shadow, no blur. Focus ring: 2px `primary`, offset 2px.

## Rules for every page
- One accent color. Status is shown with words and weight, not color chips (no green/amber/rose tiles).
- No icon tiles. Icons only where they carry meaning (rare), 16 px, muted.
- Prefer hairline dividers and whitespace over boxes. Section labels: 11 px, uppercase, wide tracking, muted.
- Big numbers use a light weight; page titles use the serif.
- Buttons: primary = solid `primary`; secondary = hairline outline; tertiary = underlined text in `primary`.
- Every interactive element keeps a visible focus state and a >= 24 px target (>= 44 px on touch where practical).
- Respect `prefers-reduced-motion`.

## Out of scope
New features, data/logic changes, new dependencies, the wellbeing check, navigation restructuring beyond restyling.

## Verification
tsc, eslint, `npm test`, production build; browser screenshots of every page in light and dark at desktop and phone widths; keyboard pass on the timer and check-in; independent Opus review.
