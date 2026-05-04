
# MindOS - Personal Cognitive Load Tracker

MindOS is a privacy-first mental health and emotion journal combined with a cognitive load and focus tracker. It helps you track your daily state, manage tasks, focus with a Pomodoro timer, and visualize your cognitive trends over time.

## Features

- **Daily Check-ins**: Track mood, stress, energy, and sleep.
- **Journal**: Write daily thoughts and reflections.
- **Tasks**: Manage your daily to-dos with priority and categories.
- **Focus Timer**: Pomodoro-style timer to track focus sessions and distractions.
- **Cognitive Load Score**: Automatically calculated daily metric based on your focus, difficulty, and stress levels.
- **Insights**: Visual charts for mood, sleep, focus, and cognitive load trends.
- **Privacy First**: Your data is yours. Export or delete it at any time.

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS
- **Components**: shadcn/ui
- **Database**: Supabase (Postgres)1
- **Auth**: Supabase Auth
- **Charts**: Recharts
- **Validation**: Zod + React Hook Form

## Getting Started

### Prerequisites

- Node.js 18+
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
    Run the SQL script provided in `docs/schema.sql` in your Supabase SQL Editor to set up tables and RLS policies.

5.  **Run Locally**
    ```bash
    npm run dev
    ```
    Open [http://localhost:3000](http://localhost:3000).

## Deployment

Deploy easily to Vercel:

1.  Push your code to GitHub.
2.  Import the project in Vercel.
3.  Add the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` environment variables.
4.  Deploy.

## Cognitive Load Calculation

The Cognitive Load Score (0-100) is calculated based on:
- **Workload**: Total focus minutes.
- **Difficulty**: Average perceived difficulty of tasks.
- **Stress**: Daily stress level.
- **Sleep**: Sleep penalty for less than 7 hours.
- **Distractions**: Number of distractions during focus sessions.

## License

MIT
