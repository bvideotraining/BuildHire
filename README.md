# BuildHire — Construction & Site-Office Recruitment Platform

Bilingual (**English LTR / Arabic RTL**) recruitment, AI CV/ATS studio, talent directory, technical assessment, and admin operations platform built for the construction industry (field trades, site engineering, BIM/planning, HSE safety, HR, accounting, procurement, and office support).

## Architecture Overview
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, Recharts analytics.
- **Backend API (`server.ts`)**: Express server verifying Firebase ID tokens and proxying `/api/resumes/parse`, `/api/resumes/ats-analyze`, and `/api/resumes/screen-candidate` via `@google/genai` (`GEMINI_API_KEY` stays server-side).
- **Database & Auth**: Firebase Authentication + Cloud Firestore governed by hardened Eight-Pillar rules (`firestore.rules` & `firebase-blueprint.json`), plus normalized PostgreSQL reference schema (`prisma/schema.prisma`).

## Implemented Modules (Phases 1–10)
1. **Product Plan & Design System (Phases 1–2)**: Sitemap, user flows, RBAC matrix, ER model, Slate/Safety-Orange tokens, LTR/RTL components.
2. **Database & Auth (Phases 3–4)**: Prisma schema + Firestore seed catalog, role-aware registration/login, Google Sign-In, email verification, `<ProtectedRoute />`, Seeker & Employer onboarding.
3. **Jobs, Applications & Social Sharing (Phase 5)**: Filterable/paginated `JobFeed`, job detail & application tracking with UTM attribution, Employer posting console, Canvas 1080×1080 & 1080×1920 social share cards with QR codes.
4. **Resumes & AI ATS Studio (Phase 6)**: `ResumeUploadZone` (magic-byte PDF/DOCX scan + Gemini JSON parsing), `ResumeBuilderAts` (versioned CVs + ATS scorer), and `CvScreeningPanel`.
5. **Talent Search, Messaging & Pipeline (Phase 7)**: Filterable candidate directory with `Invite to Apply`, participant-scoped `MessagingCenter`, and `HiringPipelineBoard`.
6. **Assessments & Credentials (Phase 8)**: `AssessmentCenter` supporting `ENGLISH_CEFR` (`A1`–`C2`) and 5 technical tracks, timed randomized sessions, automated scoring, SVG/print certificates, public verification lookup, and `AdminQuestionBank`.
7. **Admin Dashboard & CMS (Phase 9)**: Multi-tab `AdminDashboard` with Recharts revenue & user growth charts, user role/status moderation, employer verification queue, job moderation, immutable `/auditLogs`, and bilingual `/cmsContent`.
8. **Testing, CI & Docker (Phase 10)**: `TestingStrategy.md`, runnable unit tests (`tests/unit/scoringEngine.test.ts`), GitHub Actions CI (`.github/workflows/ci.yml`), and multi-stage `Dockerfile`.

## Quick Start

### 1. Environment Variables
Copy `.env.example` and configure server-side secrets (never expose `GEMINI_API_KEY` with `VITE_` prefix):
```bash
cp .env.example .env
```

### 2. Install & Run Development Server
```bash
npm install
npm run dev
```
The Express + Vite development server listens on `http://localhost:3000`.

### 3. Quality Gates & Tests
```bash
npm run lint          # TypeScript check (tsc --noEmit)
npm run test:unit     # Run unit tests for AI scoring, ATS, CV screening & CEFR grading
npx eslint firestore.rules
npm run build         # Production Vite bundle
```

### 4. Production Docker Build
```bash
docker build -t buildhire-web .
docker run -p 3000:3000 -e GEMINI_API_KEY="your-key" buildhire-web
```
