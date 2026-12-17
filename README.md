# Veyskill

**Structured Mastery From Open Video — Built With Motion Precision, Synced AI Guidance & Creator Attribution.**

Veyskill organizes open public YouTube lectures and multi-hour technical courses into sequential structured learning tracks with ambient AI comprehension tutoring, graded quizzes, end-of-episode auto-advance transitions, verifiable SHA-256 credentials, and full creator attribution.

---

## Core Architecture

- **Framework:** Next.js 16 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS v4 (`web/`)
- **Course & Playlist Converter (`POST /api/youtube/import`):** Converts public YouTube playlist feeds and long-form lectures (`>= 35m`) into sequential study episodes with extracted creator profile avatars (`yt3.googleusercontent.com`) and timestamps.
- **Contextual AI Tutor (`POST /api/ai-tutor`):** Supports optional `GEMINI_API_KEY` or `OPENAI_API_KEY` with automatic deterministic syllabus-grounded fallback when running without external LLM keys.
- **Kinetic Motion & Apple-Grade Light UI:** Critically damped cursor-tilt spotlight cards (`SpotlightTiltCard`), draggable velocity-projected hero carousel (`HeroBannerCarousel`), animated metric counters, frosted translucent layers, and `prefers-reduced-motion` support.
- **2027 Compliance & Creator Protection:** Official `youtube-nocookie.com` embed playback preserving creator views and channel ownership, live first-party cookie consent (`veyskill_consent`, `veyskill_prefs`), and dedicated governance pages (`/terms`, `/privacy`, `/cookies`, `/copyright`).

---

## Project Layout

```text
veyskill/
├── package.json        # Workspace scripts forwarding to web/
├── README.md
└── web/                # Next.js 16 application (Vercel Root Directory: web)
    ├── next.config.ts
    ├── package.json
    ├── public/brand/   # Official Veyskill SVG/PNG identity assets
    ├── scripts/        # Cross-platform Next runner
    └── src/
        ├── app/        # App Router pages & API handlers
        ├── components/ # Navbar, Studio, Interactive Hero, Consent UI
        ├── data/       # Curated courses, creator bios & avatars
        └── lib/        # Search engine, SHA-256 vault, cookie consent
```

---

## Local Development

```bash
cd web
npm install
cp .env.example .env.local   # Optional: configure GEMINI_API_KEY or OPENAI_API_KEY
npm run lint
npm run build
npm run dev
```

Or from the workspace root:

```bash
npm run dev
npm run lint
npm run build
npm run start
```

---

## Key Routes

| Route | Purpose |
| --- | --- |
| `/` | Kinetic banner showcase, bento overview, live interactive flow simulator, and attributed creators |
| `/explore` | Multi-facet curriculum filter & full-site chapter/lesson search |
| `/create` | One-paste YouTube playlist & long-video course generator |
| `/courses/[slug]` | Course syllabus, module breakdown, creator bio, and credential preview |
| `/learn/[slug]` | Focused Learning Studio with auto-play, 3-second blur handoff, graded quiz, notes, and AI Tutor |
| `/certificates` & `/verify/[certId]` | Personal credential vault & public `VEY-2027-*` SHA-256 certificate verification |
| `/terms`, `/privacy`, `/cookies`, `/copyright` | 2027 Terms of Service, Privacy erasure controls, live Cookie toggles, and DMCA opt-out form |

---

## Deploying to Vercel

This repository places the Next.js app cleanly inside `web/`:

1. Import `https://github.com/Channu0012/veyskill` on Vercel (or run `vercel --prod` from `web/`).
2. Set **Root Directory** to `web`.
3. Optionally configure `GEMINI_API_KEY` or `OPENAI_API_KEY` under Project Environment Variables.
