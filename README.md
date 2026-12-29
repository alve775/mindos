
# MindOS - Personal Cognitive Load Tracker

MindOS is a privacy-first mental health and emotion journal combined with a cognitive load and focus tracker. It helps you track your daily state, manage tasks, focus with a Pomodoro timer, and visualize your cognitive trends over time.

## Features

- **Daily Check-ins**: Track mood, stress, energy, and sleep.
- **Journal**: Write daily thoughts and reflections.
- **Wellbeing suggestions**: Request one small action based on journal tags, mood, check-in answers or focus time. See why it appeared and ask for another idea.
- **Tasks**: Manage your daily to-dos with priority and categories.
- **Focus Timer**: Pomodoro-style timer to track focus sessions and distractions. After each focus session you rate how difficult it was and how focused you were (optional).
- **Cognitive Load Score**: Automatically calculated daily metric based on your focus, difficulty, and stress levels.
- **Insights**: Visual charts for mood, sleep, focus, and cognitive load trends.
- **Privacy First**: Browser data supports local export and deletion. The account trial covers Journal entries only.

## Try the suggestion feature

With Node.js 22.12+ installed, run the guest demo from a fresh checkout on macOS or Linux without any account or environment variables.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000/?demo=1](http://localhost:3000/?demo=1) to jump straight into the 7-day sample data demo, or [http://localhost:3000/](http://localhost:3000/) to choose between sample data and starting fresh. **Use it myself** in the demo bar opens your personal data in this browser, initially empty. The demo and your own data are stored separately.

By default the look follows the time of day: light from 5 am to 5 pm, then dark. Choose **Auto**, **Light** or **Dark** in Settings.

1. Open [Journal](http://localhost:3000/journal). Select **Restless** under Tags, then **Get a suggestion**. You can try this before saving.
2. Read **Why this?** and choose **Another idea**. Close the dialog and add **Want professional support** to see how an explicit request for professional support takes priority.
3. On [Today](http://localhost:3000/), complete a check-in with energy 2/10 (or choose **Use it myself** to start fresh). Request a suggestion to see how low energy changes the first option.

The [TypeScript rules](lib/wellbeing.ts) run in the browser only when requested. Journal uses the open entry’s tags and mood, plus today’s check-in only for new entries or entries created today. Today uses the check-in and completed focus minutes. The feature stores no suggestion history, sends no text to an AI service and needs no new database tables. The separate account journal uses tags and mood only during the Neon trial.

Suggestions are general wellbeing prompts. MindOS does not monitor entries, diagnose conditions or assess emergencies. **Find support** opens an in-app panel with emergency guidance and a link to [Find A Helpline](https://findahelpline.com/) independently of any score.

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS
- **Components**: shadcn/ui
- **Database**: Neon PostgreSQL (account journal)
- **Auth**: Neon Auth
- **Charts**: Recharts
- **Validation**: Zod + React Hook Form

## Getting Started

### Phase 2 • Neon Journal trial

Use Node.js 22.12+ and run `npm ci`, then `npm run dev`. Open [MindOS](http://localhost:3000/) for personal use or [the demo](http://localhost:3000/?demo=1) for sample data. Both work without credentials. The old guest-mode environment flags are no longer needed.

**Log in** or **Sign up** opens a separate account journal at `/app/journal` when configured. No browser or demo entries are uploaded. The other dashboard features remain browser-only in this trial. See [Neon setup and two-account verification](docs/neon-phase2.md) before testing the cloud experience. Supabase is inactive on this branch.

### Browser storage

The service worker caches only bundled public assets, icons, and the manifest. Dashboard pages and server-rendered data require a network connection. On activation, the worker deletes previous MindOS caches, including private pages saved by the old worker; existing installations must load the updated worker online for that cleanup to run.

Guest data is saved as one validated snapshot under `mindos:data:v1`. Existing per-table storage keys remain readable and migrate on the next successful save. Imports validate the entire backup before writing; omitted sections retain their current data. If browser storage is blocked or full, the app reports the failure and keeps form drafts available to retry. An unfinished focus-session save has a dedicated retry button.

### Local checks and fonts

Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build` before releasing changes. Inter Tight is bundled with its SIL Open Font License in `app/fonts`, so production builds do not need to fetch fonts from Google. See [font provenance](app/fonts/README.md).

## Cognitive Load Calculation

The Cognitive Load Score (0-100) is a weighted sum of five factors, each normalized to 0-1 (see `lib/cognitive-score.ts`):

| Factor | Weight | Normalization |
| --- | --- | --- |
| Workload | 0.35 | `min(focus_minutes / 240, 1)` |
| Difficulty | 0.25 | `avg_difficulty / 10` |
| Stress | 0.20 | `stress / 10` (baseline 5 with no check-in) |
| Sleep | 0.15 | `clamp((7 - sleep_hours) / 4, 0, 1)` (baseline 7h) |
| Distractions | 0.05 | `min(distractions / 10, 1)` |

`score = round(100 * Σ weight × factor)`

Difficulty is the average of the ratings you give focus sessions. A session you skip rating isn't counted as zero: it's left out of the average, and if none of the day's sessions are rated the day counts as medium difficulty (5). Break sessions never count as focus time.

Days are computed in your local timezone (the browser reports it via a `tz` cookie). Guest mode uses exactly the same formula and session rules (`summarizeSessions` in `lib/cognitive-score.ts`).

## License

MIT
