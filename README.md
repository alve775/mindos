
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
- **Privacy First**: Your data is yours. Export or delete it at any time.

## Try the suggestion feature

With Node.js 22.12+ installed, run the guest demo from a fresh checkout on macOS or Linux without any Supabase account or environment variables.

```sh
npm ci
AUTH_DISABLED=true npm run dev -- --hostname 127.0.0.1
```

Open [http://127.0.0.1:3000/?demo=1](http://127.0.0.1:3000/?demo=1) to jump straight into the 7-day sample data demo, or [http://127.0.0.1:3000/](http://127.0.0.1:3000/) to choose between sample data and starting fresh. **Use it myself** in the demo bar opens an empty app saved in your browser. The demo and your own data are stored separately.

By default the look follows the time of day: light from 5 am to 5 pm, then dark. Choose **Auto**, **Light** or **Dark** in Settings.

1. Open [Journal](http://127.0.0.1:3000/journal). Select **Restless** under Tags, then **Get a suggestion**. You can try this before saving.
2. Read **Why this?** and choose **Another idea**. Close the dialog and add **Want professional support** to see how an explicit request for professional support takes priority.
3. On [Today](http://127.0.0.1:3000/), complete a check-in with energy 2/10 (or choose **Use it myself** to start fresh). Request a suggestion to see how low energy changes the first option.

The [TypeScript rules](lib/wellbeing.ts) run in the browser only when requested. Journal uses the open entry’s tags and mood, plus today’s check-in only for new entries or entries created today. Today uses the check-in and completed focus minutes. The feature stores no suggestion history, sends no text to an AI service and needs no new database tables. Signed-in journal saves still use Supabase.

Suggestions are general wellbeing prompts. MindOS does not monitor entries, diagnose conditions or assess emergencies. **Find support** opens an in-app panel with emergency guidance and a link to [Find A Helpline](https://findahelpline.com/) independently of any score.

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS
- **Components**: shadcn/ui
- **Database**: Supabase (Postgres)
- **Auth**: Supabase Auth
- **Charts**: Recharts
- **Validation**: Zod + React Hook Form

## Getting Started

### Prerequisites

- Node.js 22.12+
- Supabase Account

### Setup

1.  **Clone the repository**
    ```bash
    git clone <your-repo-url>
    cd mindos
    ```

2.  **Install Dependencies**
    ```bash
    npm install
    ```

3.  **Environment Variables**
    Create a `.env.local` file in the root directory:
    ```env
    NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
    NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
    ```

4.  **Database Setup**
    Run `schema.sql` (repo root) in your Supabase SQL Editor to set up tables and RLS policies.

    **Existing databases** created before these changes must also run, in order:
    - `migrations/001_journal_fields_and_delete_policies.sql` (journal title/mood, delete policies)
    - `migrations/002_optional_session_ratings.sql` (session difficulty/focus ratings become optional; focus sessions cannot be saved without it)

5.  **Run Tests**
    ```bash
    npm test
    ```

6.  **Run Locally**
    ```bash
    npm run dev
    ```
    Open [http://localhost:3000](http://localhost:3000).

### Guest Mode

Set `NEXT_PUBLIC_AUTH_DISABLED=true` (or `AUTH_DISABLED=true`) to skip login. Data is then stored in the browser's `localStorage` instead of the database. No Supabase settings are needed. The first time someone uses their own data, a short notice explains that it is saved only in that browser.

The server resolves both guest-mode flags and passes the decision to dashboard components, so `AUTH_DISABLED=true` alone also enables local browser saves. Changes to `NEXT_PUBLIC_AUTH_DISABLED` require a rebuild because Next.js bundles public environment values at build time.

The service worker caches only bundled public assets, icons, and the manifest. Dashboard pages and server-rendered data require a network connection. On activation, the worker deletes previous MindOS caches, including private pages saved by the old worker; existing installations must load the updated worker online for that cleanup to run.

Guest data is saved as one validated snapshot under `mindos:data:v1`. Existing per-table storage keys remain readable and migrate on the next successful save. Imports validate the entire backup before writing; omitted sections retain their current data. If browser storage is blocked or full, the app reports the failure and keeps form drafts available to retry. An unfinished focus-session save has a dedicated retry button.

In signed-in mode, saving a check-in or session can succeed even if score recalculation fails. The app confirms the saved record and shows a persistent warning with a **Retry score** action. A failed database read leaves the previous score untouched.

### Local checks and fonts

Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build` before releasing changes. Inter Tight is bundled with its SIL Open Font License in `app/fonts`, so production builds do not need to fetch fonts from Google. See [font provenance](app/fonts/README.md).

## Deployment

Deploy easily to Vercel:

1.  Push your code to GitHub.
2.  Import the project in Vercel.
3.  Add the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` environment variables.
4.  Deploy.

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
